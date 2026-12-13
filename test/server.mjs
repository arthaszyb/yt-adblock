import https from 'node:https'; import fs from 'node:fs';
const dir = new URL('.', import.meta.url).pathname;
https.createServer({key: fs.readFileSync(dir+'key.pem'), cert: fs.readFileSync(dir+'cert.pem')}, (req, res) => {
  if (req.url.startsWith('/youtubei/v1/player')) { res.setHeader('content-type','application/json'); res.end(JSON.stringify({adPlacements:[1], adBreakHeartbeatParams:"x", playabilityStatus:{status:"OK"}})); return; }
  res.setHeader('content-type','text/html'); res.end(fs.readFileSync(dir+'fake-page.html'));
}).listen(8443);
