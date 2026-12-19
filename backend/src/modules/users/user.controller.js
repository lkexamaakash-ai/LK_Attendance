const { getOne } = require("../branch/branch.controller");
const { getBranchById } = require("../branch/branch.service");
const {
  assignUserToBranch,
  bulkAssignUsersToBranch,
  getUsersByBranch,
  makeBrancheAdmin,
  getAllUser,
  branchDashboard,
  dashboardSummary,
  branchDashboardSummary,
  updateUser,
  deleteUser,
  userDashboard,
  getMyProfile,
  updateMyProfile: updateMyProfileService,
  activateUser,
} = require("./user.service");

const assignToBranch = async (req, res) => {
  try {
    const { userId, branchId } = req.body;

    if (!userId || !branchId) {
      return res.status(400).json({
        message: "userId and branchId is required",
      });
    }

    const user = await assignUserToBranch(
      Number(userId),
      Number(branchId),
      req.user
    );

    res.json({
      success: true,
      message: "User assigned to branch successfully",
      data: user,
    });
  } catch (error) {
    res.status(400).json({
      message: error.message,
    });
  }
};

const bulkAssignToBranch = async (req, res) => {
  try {
    const { userIds, branchId } = req.body;

    if (!Array.isArray(userIds) || !branchId) {
      return res.status(400).json({
        message: "userIds array and branchId are required",
      });
    }

    const result = await bulkAssignUsersToBranch(
      userIds.map(Number),
      Number(branchId),
      req.user
    );

    res.json({
      success: true,
      message: "Bulk branch assignment completed",
      data: result,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const listUsersByBranch = async (req, res) => {
  try {
    const branchId = Number(req.params.branchId);

    if (!branchId) {
      return res.status(400).json({
        message: "Invalid BranchId",
      });
    }

    const users = await getUsersByBranch(branchId, req.user);

    res.json({
      success: true,
      data: users,
    });
  } catch (error) {
    res.status(403).json({
      message: error.message,
    });
  }
};

const promoteToBranchAdmin = async (req, res) => {
  try {
    const { userId, branchId } = req.body;

    console.log(userId);

    if (!userId || !branchId) {
      return res.status(400).json({ message: "userId and branchId required" });
    }

    const user = await makeBrancheAdmin(Number(userId), Number(branchId));

    res.json({
      success: true,
      message: "User promoted to Branch Admin",
      data: user,
    });
  } catch (error) {
    res.status(400).json({
      message: error.message,
    });
  }
};

const AllUser = async (req, res) => {
  try {
    const user = await getAllUser(req.user);

    return res.json({
      success: true,
      message: "All User",
      data: user,
    });
  } catch (err) {
    res.status(err.message === "Access Denied" ? 403 : 400).json({
      message: err.message,
    });
  }
};

const DashboardData = async (req, res) => {
  try {
    const dashboard = await branchDashboard();

    return res.json({
      success: true,
      message: "Dashboard",
      data: dashboard,
    });
  } catch (err) {
    res.status(400).json({
      message: err.message,
    });
  }
};

const DashboardSummary = async (req, res) => {
  try {
    const data = await dashboardSummary();
    return res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

const BranchDashboardSummary = async (req, res) => {
  try {
    const data = await branchDashboardSummary(req.user.id);
    return res.json({ success: true, data });
  } catch (err) {
    res.status(err.message === "Access Denied" ? 403 : 400).json({ success: false, message: err.message });
  }
};

const userDashboardData = async (req, res) => {
  try {
    const { branchId, userId } = req.query;
    const dashboard = await userDashboard({
      branchId: Number(branchId),
      userId: Number(userId),
    });

    return res.json({
      success: true,
      message: "Dashboard",
      data: dashboard,
    });
  } catch (err) {
    res.status(400).json({
      message: err.message,
    });
  }
};

const update = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      name,
      phoneNumber,
      role,
      branchId,
      salary,
      shiftStartTime,
      shiftEndTime,
      facultyType,
      branchIds
    } = req.body;

    console.log("user update ke liye aaya hai ")
    const user = await updateUser(
      id,
      name,
      phoneNumber,
      role,
      branchId,
      salary,
      shiftStartTime,
      shiftEndTime,
      facultyType,
      branchIds
    );
    console.log("user updated")

    res.json({
      success: true,
      message: "User Updated",
      data: user,
    });
  } catch (err) {
    res.status(400).json({
      message: err.message,
    });
  }
};

const remove = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const userdelete = deleteUser(id);

    res.json({
      success: true,
      message: "User removed",
      data: userdelete,
    });
  } catch (error) {
    res.status(400).json({
      message: error.message,
    });
  }
};

const activate = async(req,res) =>{
  try{

    const {id} = req.body
    const data = await activateUser(Number(id));

    res.json({
      success:true,
      message:"User activated",
    })

  }catch(err){
    res.status(400).json({
      message:err.message,
      success:false
    })
  }
}

const sendProfileError = (res, err) => {
  if (err.status) return res.status(err.status).json({ success: false, message: err.message });
  console.error("profile error:", err);
  return res.status(500).json({ success: false, message: "Something went wrong" });
};

const myProfile = async (req, res) => {
  try {
    const data = await getMyProfile(req.user.id);
    return res.json({ success: true, data });
  } catch (err) {
    return sendProfileError(res, err);
  }
};

const updateMyProfile = async (req, res) => {
  try {
    const data = await updateMyProfileService(req.user.id, req.body || {});
    return res.json({ success: true, data });
  } catch (err) {
    return sendProfileError(res, err);
  }
};

module.exports = {
  myProfile,
  updateMyProfile,
  assignToBranch,
  bulkAssignToBranch,
  listUsersByBranch,
  promoteToBranchAdmin,
  AllUser,
  DashboardData,
  DashboardSummary,
  BranchDashboardSummary,
  update,
  remove,
  userDashboardData,
  activate
};
