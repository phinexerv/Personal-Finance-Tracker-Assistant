const handler = require('../dist/vercel').default;

module.exports = async function (req, res) {
  return handler(req, res);
};
