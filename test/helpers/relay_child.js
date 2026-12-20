// A relay in its own process, for checks that need environment set before mediabin.js loads
// (LT_BIN_MAX). Prints nothing; tells the parent its port over IPC.
const path = require('path');
const relay = require('../../relay.js');
const server = relay.createServer(path.join(__dirname, '..', '..', 'lt.html'), { mediaDir: process.argv[2] });
server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }));
