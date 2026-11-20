// E2E: submitAttempt přes Functions+Auth+Firestore emulátory
const FS="http://127.0.0.1:8289", AU="http://127.0.0.1:9299", FN="http://127.0.0.1:5299/demo-krizik/us-central1";
const j=(u,o)=>fetch(u,o).then(async r=>({s:r.status,b:await r.json().catch(()=>null)}));
const H={"content-type":"application/json",Authorization:"Bearer owner"};
async function user(email){
  const r=await j(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password:"pass1234"})});
  return r.b.idToken;
}
const put=(path,fields)=>j(`${FS}/v1/projects/demo-krizik/databases/(default)/documents/${path}`,{method:"PATCH",headers:H,body:JSON.stringify({fields})});
const str=v=>({stringValue:v}), int=v=>({integerValue:String(v)});
await put("tests/t1",{title:str("T"),isActive:{booleanValue:true},maxAttempts:int(2),timeLimit:int(1),questions:{arrayValue:{values:[{mapValue:{fields:{q:str("a"),opts:{arrayValue:{values:[str("x"),str("y")]}}}}},{mapValue:{fields:{q:str("b"),opts:{arrayValue:{values:[str("x"),str("y")]}}}}}]}}});
await put("testAnswers/t1",{answers:{arrayValue:{values:[{mapValue:{fields:{a:int(1),exp:str("e1")}}},{mapValue:{fields:{a:int(0),exp:str("e2")}}}]}}});
await put("tests/hid",{title:str("H"),isActive:{booleanValue:false},questions:{arrayValue:{values:[]}}});
const tok=await user("jan@skolakrizik.cz");
const call=(data,t=tok)=>j(`${FN}/submitAttempt`,{method:"POST",headers:{"content-type":"application/json",...(t?{Authorization:"Bearer "+t}:{})},body:JSON.stringify({data})});
const out=[]; const ok=(n,c,x)=>{console.log(c?"✔":"✘",n,c?"":JSON.stringify(x));};
let r=await call({testId:"t1",userAnswers:[1,0],duration:30});
ok("Správné odpovědi (původní pořadí) -> 2/2, známka 1",r.b?.result?.score===2&&r.b.result.grade===1,r);
ok("Review klíč vrácen",Array.isArray(r.b?.result?.review)&&r.b.result.review[0].exp==="e1",r);
r=await call({testId:"t1",userAnswers:[0,1],duration:99999});
ok("Špatné odpovědi -> 0/2, známka 5; duration oříznuta",r.b?.result?.score===0&&r.b.result.grade===5,r);
r=await call({testId:"t1",userAnswers:[1,0],duration:5});
ok("3. pokus nad limit maxAttempts=2 odmítnut",r.b?.error?.status==="RESOURCE_EXHAUSTED",r);
r=await call({testId:"hid",userAnswers:[]});
ok("Skrytý test nelze odevzdat",r.b?.error?.status==="PERMISSION_DENIED",r);
r=await call({testId:"t1",userAnswers:[]},null);
ok("Bez přihlášení odmítnuto",r.b?.error?.status==="UNAUTHENTICATED",r);
const tok2=await user("x@gmail.com");
r=await call({testId:"t1",userAnswers:[]},tok2);
ok("Cizí doména odmítnuta",r.b?.error?.status==="PERMISSION_DENIED",r);
const d=await j(`${FS}/v1/projects/demo-krizik/databases/(default)/documents/attempts`,{headers:H});
const f=d.b.documents?.[0]?.fields||{};
ok("Attempt má answers/startedAt/status=finished",f.answers&&f.startedAt&&f.status?.stringValue==="finished",Object.keys(f));
const u=await j(`${FS}/v1/projects/demo-krizik/databases/(default)/documents/users`,{headers:H});
const cnt=u.b.documents?.[0]?.fields?.attemptCount?.mapValue?.fields?.t1?.integerValue;
ok("attemptCount = 2 po dvou odevzdáních (bez dvojitého počítání)",cnt==="2",cnt);
