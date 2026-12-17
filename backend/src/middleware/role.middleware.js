const requireRole = (...role) =>{
    return (req,res,next) =>{
        if(!role.includes(req.user.role)){
            return res.status(403).json({
                message:"Access Denied"
            })
        }
        next();
    }
}

// Allowed for the listed roles, or for the user themself when the id in the URL is their own.
// Example: faculty can read their own salary summary, admins can read anyone's.
const requireSelfOrRole = (param, ...role) => {
    return (req, res, next) => {
        // the id can be in the URL path (/:facultyId) or in the query string (?staffId=)
        const id = req.params[param] !== undefined ? req.params[param] : req.query[param];
        const isSelf = id !== undefined && Number(id) === Number(req.user.id);
        if (!isSelf && !role.includes(req.user.role)) {
            return res.status(403).json({
                message: "Access Denied"
            })
        }
        next();
    }
}

module.exports = {requireRole, requireSelfOrRole};