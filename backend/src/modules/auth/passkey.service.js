const jwt = require("jsonwebtoken");
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require("@simplewebauthn/server");
const { isoBase64URL } = require("@simplewebauthn/server/helpers");
const { prisma } = require("../../config/db");
const { allowedOrigins } = require("../../config/origins");
const { buildLoginResult } = require("./auth.service");

const RP_NAME = "LK Academy";

class PasskeyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The challenge is kept in a short-lived signed token (not in memory), so it survives a server restart.
// It uses its own secret, so it can never be used as a login token.
const challengeSecret = () => `${process.env.JWT_SECRET}:passkey-challenge`;
const signChallenge = (payload) => jwt.sign(payload, challengeSecret(), { expiresIn: "5m" });
const readChallenge = (token, purpose) => {
  try {
    const data = jwt.verify(token, challengeSecret());
    if (data.purpose !== purpose) throw new Error("wrong purpose");
    return data;
  } catch {
    throw new PasskeyError(400, "This request has expired. Please try again.");
  }
};

// A passkey only works on the website address it was made for. It must be one of our own addresses.
const siteOf = (req) => {
  const origin = req.headers.origin;
  if (!origin || !allowedOrigins.includes(origin)) {
    throw new PasskeyError(400, "Fingerprint login is not available from this address");
  }
  return { origin, rpID: new URL(origin).hostname };
};

const cleanName = (v) => String(v || "").trim().slice(0, 60) || null;

const descriptor = (c) => ({
  id: isoBase64URL.toBuffer(c.credentialId),
  type: "public-key",
  transports: c.transports ? c.transports.split(",") : undefined,
});

// ---------- add a passkey (the user is logged in) ----------
const registrationOptions = async (req) => {
  const { rpID } = siteOf(req);
  const user = await prisma.user.findUnique({
    where: { id: Number(req.user.id) },
    select: { id: true, name: true, phoneNumber: true, isActive: true, passkeys: true },
  });
  if (!user || !user.isActive) throw new PasskeyError(403, "Not allowed");

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userID: String(user.id),
    userName: user.phoneNumber,
    userDisplayName: user.name,
    attestationType: "none",
    excludeCredentials: user.passkeys.map(descriptor), // the same phone is not added twice
    authenticatorSelection: {
      residentKey: "required", // lets the phone offer the account without typing the phone number
      userVerification: "required", // fingerprint, face or screen lock
    },
  });

  return { options, challengeToken: signChallenge({ purpose: "register", userId: user.id, challenge: options.challenge }) };
};

const registrationVerify = async (req) => {
  const { origin, rpID } = siteOf(req);
  const { response, challengeToken, deviceName } = req.body || {};
  if (!response || !challengeToken) throw new PasskeyError(400, "Missing details");

  const data = readChallenge(challengeToken, "register");
  if (data.userId !== Number(req.user.id)) throw new PasskeyError(403, "Not allowed");

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: data.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
  } catch (err) {
    throw new PasskeyError(400, "Could not verify the fingerprint. Please try again.");
  }
  if (!verification.verified || !verification.registrationInfo) {
    throw new PasskeyError(400, "Could not verify the fingerprint. Please try again.");
  }

  const { credentialID, credentialPublicKey, counter } = verification.registrationInfo;
  const credentialId = isoBase64URL.fromBuffer(credentialID);

  const exists = await prisma.passkeyCredential.findUnique({ where: { credentialId } });
  if (exists) throw new PasskeyError(409, "This phone is already added");

  const saved = await prisma.passkeyCredential.create({
    data: {
      userId: data.userId,
      credentialId,
      publicKey: isoBase64URL.fromBuffer(credentialPublicKey),
      counter,
      transports: Array.isArray(response.response?.transports) ? response.response.transports.join(",") : null,
      deviceName: cleanName(deviceName),
    },
    select: { id: true, deviceName: true, createdAt: true, lastUsedAt: true },
  });
  return saved;
};

// ---------- log in with a passkey (nobody is logged in yet) ----------
const loginOptions = async (req) => {
  const { rpID } = siteOf(req);
  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "required",
    allowCredentials: [], // the phone shows the accounts it has
  });
  return { options, challengeToken: signChallenge({ purpose: "login", challenge: options.challenge }) };
};

const loginVerify = async (req) => {
  const { origin, rpID } = siteOf(req);
  const { response, challengeToken } = req.body || {};
  if (!response || !challengeToken || typeof response.id !== "string") throw new PasskeyError(400, "Missing details");

  const data = readChallenge(challengeToken, "login");

  const credential = await prisma.passkeyCredential.findUnique({ where: { credentialId: response.id } });
  if (!credential) throw new PasskeyError(401, "This fingerprint is not added to any account. Please log in with your password.");

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: data.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      authenticator: {
        credentialID: isoBase64URL.toBuffer(credential.credentialId),
        credentialPublicKey: isoBase64URL.toBuffer(credential.publicKey),
        counter: credential.counter,
        transports: credential.transports ? credential.transports.split(",") : undefined,
      },
    });
  } catch (err) {
    throw new PasskeyError(401, "Fingerprint login failed. Please try again or use your password.");
  }
  if (!verification.verified) throw new PasskeyError(401, "Fingerprint login failed. Please try again or use your password.");

  const user = await prisma.user.findUnique({
    where: { id: credential.userId },
    include: { branch: true, facultyBranches: { include: { branch: true } } },
  });
  if (!user || !user.isActive) throw new PasskeyError(403, "Not allowed to login");

  await prisma.passkeyCredential.update({
    where: { id: credential.id },
    data: { counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() },
  });

  return buildLoginResult(user);
};

// ---------- my passkeys ----------
const listMine = (req) =>
  prisma.passkeyCredential.findMany({
    where: { userId: Number(req.user.id) },
    select: { id: true, deviceName: true, createdAt: true, lastUsedAt: true },
    orderBy: { createdAt: "asc" },
  });

const removeMine = async (req) => {
  const id = Number(req.params.id);
  const result = await prisma.passkeyCredential.deleteMany({ where: { id, userId: Number(req.user.id) } });
  if (result.count === 0) throw new PasskeyError(404, "Not found");
  return { removed: true };
};

module.exports = { PasskeyError, registrationOptions, registrationVerify, loginOptions, loginVerify, listMine, removeMine };
