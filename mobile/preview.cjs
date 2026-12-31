// Serve the web export and authenticated API on the same origin.
const {spawn}=require('node:child_process');
const path=require('node:path');
const fs=require('node:fs');
if(!fs.existsSync(path.join(__dirname,'dist','index.html'))){
  console.error('Build the app first with npm run build:web.');
  process.exit(1);
}
const windows=process.platform==='win32';
const server=spawn(windows?'cmd.exe':'./mvnw',
  windows?['/d','/c','mvnw.cmd','spring-boot:run']:['spring-boot:run'],{
    cwd:path.resolve(__dirname,'../backend/fitnessback'),stdio:'inherit',windowsHide:true
  });
console.log('Once Spring starts, open http://localhost:'+(process.env.SERVER_PORT||8080)+'/mobile');
server.on('exit',status=>{process.exitCode=status??1});
