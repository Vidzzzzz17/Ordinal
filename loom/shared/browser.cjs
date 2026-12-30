const {deniedHost} = require('./protection.cjs');
function blocked(raw,site,mode) { return !!deniedHost(raw,site,mode); }
module.exports = { blocked, ...require("./navigation.cjs") };
