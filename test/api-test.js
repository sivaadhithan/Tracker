// End-to-end permission tests against a running server. Usage: node test/api-test.js http://localhost:8089 <adminTempPassword>
const BASE=process.argv[2], ADMIN_PW=process.argv[3];
let pass=0, fail=0; const ok=(c,msg)=>{ if(c){pass++;console.log("  ✓",msg)} else {fail++;console.log("  ✗",msg)} };
function client(){ let cookie=""; return async (path,{method="GET",body,headers={}}={})=>{
  const r=await fetch(BASE+path,{method,headers:{"Content-Type":"application/json","X-Lab-Tracker":"1",...(cookie?{cookie}:{}),...headers},body:body?JSON.stringify(body):undefined});
  const sc=r.headers.get("set-cookie"); if(sc) cookie=sc.split(";")[0]; let j={}; try{j=await r.json()}catch(e){} return {s:r.status,j}; }; }
(async()=>{
  const A=client(), E=client(), E2=client(), X=client();
  console.log("Login & password rules");
  ok((await A("/api/login",{method:"POST",body:{username:"admin",password:"wrong"}})).s===401,"wrong password rejected");
  let r=await A("/api/login",{method:"POST",body:{username:"admin",password:ADMIN_PW}}); ok(r.s===200&&r.j.user.mustChange,"admin signs in with temp password, must change it");
  ok((await A("/api/sync")).s===403,"nothing else works until the password is changed");
  ok((await A("/api/password",{method:"POST",body:{current:ADMIN_PW,next:"short"}})).s===400,"weak password refused");
  ok((await A("/api/password",{method:"POST",body:{current:ADMIN_PW,next:"Admin12345"}})).s===200,"admin sets own password");
  r=await A("/api/sync"); ok(r.s===200&&r.j.config.engineers.length===8,"admin reads config (8 engineers)");
  console.log("Accounts");
  r=await A("/api/users",{method:"POST",body:{username:"siva",engineer:"Siva",role:"engineer"}}); ok(r.s===200&&r.j.tempPassword,"admin creates engineer account siva");
  const sivaPw=r.j.tempPassword;
  r=await A("/api/users",{method:"POST",body:{username:"hari",engineer:"Hari",role:"engineer"}}); const hariPw=r.j.tempPassword; ok(r.s===200,"admin creates hari");
  ok((await A("/api/users",{method:"POST",body:{username:"siva2",engineer:"Siva",role:"engineer"}})).s===400,"second active account for the same engineer refused");
  ok((await E("/api/login",{method:"POST",body:{username:"siva",password:sivaPw}})).s===200,"siva signs in");
  ok((await E("/api/password",{method:"POST",body:{current:sivaPw,next:"Siva2026lab"}})).s===200,"siva changes temp password");
  await E2("/api/login",{method:"POST",body:{username:"hari",password:hariPw}}); await E2("/api/password",{method:"POST",body:{current:hariPw,next:"Hari2026lab"}});
  console.log("Data permissions");
  const rows=[{type:"P",proj:"VTD",act:"Test Case Creation",ph:4,ah:3.5,pq:10,aq:8,rem:"ok"}];
  ok((await E("/api/days/Siva/2026-11-17",{method:"PUT",body:{rows}})).s===200,"siva saves own day");
  ok((await E("/api/days/Hari/2026-11-17",{method:"PUT",body:{rows}})).s===403,"siva CANNOT save Hari's day");
  ok((await E2("/api/days/Siva/2026-11-17",{method:"PUT",body:{rows:[]}})).s===403,"hari CANNOT clear Siva's day");
  ok((await A("/api/days/Hari/2026-11-17",{method:"PUT",body:{rows}})).s===200,"admin can save for Hari");
  ok((await E("/api/config",{method:"PUT",body:{config:{engineers:["x"]}}})).s===403,"engineer CANNOT change setup");
  ok((await E("/api/users")).s===403,"engineer CANNOT list accounts");
  ok((await E("/api/users",{method:"POST",body:{username:"evil",role:"admin"}})).s===403,"engineer CANNOT create an admin");
  r=await E("/api/sync"); ok(r.s===200&&r.j.days.some(d=>d.eng==="Siva"&&d.rows[0].aq===8),"engineer reads dashboard data incl. own entry");
  ok((await X("/api/sync")).s===401,"signed-out request refused");
  ok((await E("/api/days/Siva/2026-11-18",{method:"PUT",body:{rows},headers:{"X-Lab-Tracker":""}})).s===403,"request without the app header (cross-site) refused");
  console.log("Admin controls");
  const users=(await A("/api/users")).j.users; const siva=users.find(u=>u.username==="siva"); const admin=users.find(u=>u.username==="admin");
  ok((await A(`/api/users/${admin.id}`,{method:"PATCH",body:{active:false}})).s===400,"last admin cannot be disabled");
  ok((await A(`/api/users/${siva.id}`,{method:"PATCH",body:{active:false}})).s===200,"admin disables siva");
  ok((await E("/api/sync")).s===401,"disabled user is signed out immediately");
  ok((await E("/api/login",{method:"POST",body:{username:"siva",password:"Siva2026lab"}})).s===401,"disabled user cannot sign in");
  await A(`/api/users/${siva.id}`,{method:"PATCH",body:{active:true}});
  r=await A(`/api/users/${siva.id}/reset`,{method:"POST"}); ok(r.s===200&&r.j.tempPassword,"admin resets siva's password");
  console.log("Brute force");
  let last; for(let i=0;i<6;i++) last=(await X("/api/login",{method:"POST",body:{username:"hari",password:"nope"+i}})).s;
  ok(last===429,"6th wrong attempt is locked out");
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})();
