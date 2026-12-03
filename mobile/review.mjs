export const domains=Object.freeze([
 {id:'authentication',label:'Authentication and sessions'},
 {id:'authorization',label:'Authorization and isolation'},
 {id:'input',label:'Input handling'},
 {id:'secrets',label:'Secrets management'},
 {id:'dependencies',label:'Dependencies and supply chain'},
 {id:'ci',label:'CI/CD'},
 {id:'configuration',label:'Web and cloud configuration'},
 {id:'data',label:'Data protection'},
 {id:'logging',label:'Logging and detection'},
 {id:'recovery',label:'Recovery'}
]);
export const dispositions=Object.freeze(['finding','no_finding','not_applicable','unverified']);
const filled=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2000;
export function assessReview(input){
 const missing=['target','scope','owner'].filter(k=>!filled(input?.[k]));
 for(const {id} of domains){const record=input?.domains?.[id];if(!dispositions.includes(record?.status)||!filled(record?.note))missing.push(id);}
 return {status:missing.length?'INCOMPLETE':'READY_FOR_MANUAL_REVIEW',missing,evidence:'UNVERIFIED',authority:'NONE'};
}
