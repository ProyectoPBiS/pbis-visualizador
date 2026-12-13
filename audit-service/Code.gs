/* Install in a PRIVATE Google Sheet via Extensions > Apps Script.
 * This service receives access metadata only, not school records or passwords.
 * No public API reads registrations or events. doPost is the sole write endpoint.
 */
const PBIS_HEADERS={
 auth:['Clave','Proyecto','Version','Cuenta','Rol','DNI parcial','Etiqueta','Hash de escritura','Centro autorizado','Origen'],
 events:['Evento','Proyecto','Version','Cuenta','DNI parcial','Etiqueta','Sesion','Archivo','Tipo','Hora cliente','Recibido UTC','Centros','Origen','Usuario'],
 sessions:['Clave','Proyecto','Version','Cuenta','DNI parcial','Etiqueta','Sesion','Archivo','Apertura cliente','Apertura recibida UTC','Ultima actividad cliente','Ultima actividad recibida UTC','Cierre cliente','Cierre recibido UTC','Estado','Centros','Origen','Usuario']
};
function onOpen(){SpreadsheetApp.getUi().createMenu('PBIS').addItem('Preparar registro','setupPbisRegistry').addItem('Registrar un proyecto / conectar orientación','showPbisRegistration').addToUi();}
function setupPbisRegistry(){
 requireOwner_();
 const book=SpreadsheetApp.getActiveSpreadsheet();if(!book)throw Error('Abre el editor desde la hoja privada.');
 PropertiesService.getScriptProperties().setProperty('PBIS_AUDIT_SPREADSHEET_ID',book.getId());
 PropertiesService.getScriptProperties().setProperty('PBIS_AUDIT_OWNER_EMAIL',Session.getEffectiveUser().getEmail());
 ensureSheet_(book,'Autorizaciones',PBIS_HEADERS.auth);ensureSheet_(book,'Eventos',PBIS_HEADERS.events);ensureSheet_(book,'Sesiones',PBIS_HEADERS.sessions);
 SpreadsheetApp.getUi().alert('Registro preparado. Esta hoja debe permanecer privada; no la publiques ni la compartas con las cuentas docentes.');
}
function showPbisRegistration(){SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutputFromFile('Registro').setWidth(560).setHeight(390),'Registrar proyecto PBIS');}
function requireOwner_(){const active=Session.getActiveUser().getEmail(),effective=Session.getEffectiveUser().getEmail(),configured=PropertiesService.getScriptProperties().getProperty('PBIS_AUDIT_OWNER_EMAIL');if(!active||active!==effective||(configured&&active!==configured))throw Error('Solo la cuenta propietaria puede registrar proyectos desde su hoja privada.');}
function book_(){const id=PropertiesService.getScriptProperties().getProperty('PBIS_AUDIT_SPREADSHEET_ID');if(!id)throw Error('Receptor sin preparar.');return SpreadsheetApp.openById(id);}
function ensureSheet_(book,name,headers){let s=book.getSheetByName(name);if(!s){s=book.insertSheet(name);s.appendRow(headers);s.setFrozenRows(1);}else if(s.getLastRow()===0)s.appendRow(headers);else {const previous=s.getRange(1,1,1,s.getLastColumn()).getValues()[0];if(JSON.stringify(previous)!==JSON.stringify(headers)){const oldLength={Autorizaciones:8,Eventos:11,Sesiones:15}[name];if(previous.length!==oldLength||JSON.stringify(previous)!==JSON.stringify(headers.slice(0,oldLength)))throw Error('La hoja '+name+' no tiene los encabezados esperados.');s.getRange(1,1,1,headers.length).setValues([headers]);}}return s;}
function rows_(s){return s.getLastRow()>1?s.getRange(2,1,s.getLastRow()-1,s.getLastColumn()).getValues():[];}
function safe_(v){return typeof v==='string'&&/^[=+\-@]/.test(v)?'\u200b'+v:v;}
function write_(s,index,row){s.getRange(index,1,1,row.length).setNumberFormats([row.map(v=>typeof v==='number'?'0':'@')]).setValues([row.map(safe_)]);}
function append_(s,row){write_(s,s.getLastRow()+1,row);}
function key_(p,r,u){return p+'|'+r+'|'+u;}
function hash_(value){return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,value,Utilities.Charset.UTF_8));}
function uuid_(s){return typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);}
function classroomLabel_(label){return typeof label==='string'&&/^Aula · [A-Z0-9][A-Z0-9_-]{0,63}$/.test(label)&&!/^Aula · \d{8}[A-Z]$/.test(label);}
function validateManifest_(m){
 if(!m||m.schema!=='pbis.audit-registration.v1'||!uuid_(m.projectId)||!Number.isInteger(m.revision)||m.revision<1||!Array.isArray(m.accounts)||!m.accounts.length||m.accounts.length>250||Object.keys(m).some(k=>!['schema','projectId','revision','accounts','center'].includes(k)))throw Error('Manifiesto no válido.');
 if(m.center!==undefined&&!validCenter_(m.center))throw Error('Centro no válido.');
 const seen=new Set();for(const a of m.accounts){const identity=a&&(a.role==='orientador'?a.label==='Equipo orientador'&&a.maskedDni==='':classroomLabel_(a.label)?a.maskedDni==='':a.label==='Docente'&&/^\d\*\d\*\*\d\*\d[A-Z]$/.test(a.maskedDni));if(!a||!/^U-[a-f0-9-]{36}$/i.test(a.userCode)||seen.has(a.userCode)||!['tutor','orientador'].includes(a.role)||!identity||!/^[-A-Za-z0-9+/]{43}=$/.test(a.tokenHash)||Object.keys(a).some(k=>!['userCode','role','maskedDni','label','tokenHash'].includes(k)))throw Error('Cuenta no válida en el manifiesto.');seen.add(a.userCode);}
 return m;
}
// Invoked only from the bound Sheet dialog, not exposed through doPost/doGet.
function registerProjectFromJson(text){
 requireOwner_();
 if(typeof text!=='string'||text.length>150000)throw Error('Manifiesto demasiado grande.');const m=validateManifest_(JSON.parse(text)),lock=LockService.getScriptLock();lock.waitLock(15000);
 try{const s=ensureSheet_(book_(),'Autorizaciones',PBIS_HEADERS.auth),rows=rows_(s);let added=0;
  for(const a of m.accounts){const key=key_(m.projectId,m.revision,a.userCode),row=[key,m.projectId,m.revision,a.userCode,a.role,a.maskedDni,a.label,safe_(a.tokenHash),m.center||'','protected'],old=rows.find(r=>r[0]===key);if(old){if(JSON.stringify([...old.slice(0,7),safe_(old[7]),old[8]||'',old[9]||'protected'])!==JSON.stringify(row))throw Error('Esa versión ya está registrada con otra configuración. Genera una nueva versión del proyecto.');}else{append_(s,row);rows.push(row);added++;}}
  return 'Proyecto v'+m.revision+' registrado: '+added+' cuentas nuevas. Las copias anteriores conservan su registro.';
 }finally{lock.releaseLock();}
}
function validateEvent_(body){
 if(!body||Object.keys(body).sort().join(',')!=='event,token'||typeof body.token!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(body.token))throw Error('Solicitud no válida.');
 const e=body.event,keys=['schema','projectId','revision','userCode','sessionId','fileName','eventId','type','clientTime'];if(e?.schema==='pbis.access.v2')keys.push('centers');
 if(!e||Object.keys(e).sort().join(',')!==keys.sort().join(',')||!['pbis.access.v1','pbis.access.v2'].includes(e.schema)||!uuid_(e.projectId)||!uuid_(e.sessionId)||!uuid_(e.eventId)||!Number.isInteger(e.revision)||e.revision<1||!/^U-[a-f0-9-]{36}$/i.test(e.userCode)||!['open','activity','close'].includes(e.type)||typeof e.fileName!=='string'||!e.fileName||e.fileName.length>180||/[\\/\x00-\x1f]/.test(e.fileName)||typeof e.clientTime!=='string'||!/^\d{4}-\d\d-\d\dT/.test(e.clientTime)||!Number.isFinite(Date.parse(e.clientTime)))throw Error('Evento no válido.');if(e.schema==='pbis.access.v2'&&(!Array.isArray(e.centers)||e.centers.length>20||new Set(e.centers).size!==e.centers.length||e.centers.some(x=>!validCenter_(x))))throw Error('Centros no válidos.');return e;
}
function writeSession_(sheet,eventRow){
 const r=eventRow,key=key_(r[1],r[2],r[3])+'|'+r[6],rows=rows_(sheet),index=rows.findIndex(x=>x[0]===key);
 const value=index<0?[key,r[1],r[2],r[3],r[4],r[5],r[6],r[7],'','','','','','','Sin cierre confirmado',r[11]||'',r[12]||'protected',r[13]||'']:rows[index];
 value[7]='No enviado';value[15]=r[11]||'';value[16]=r[12]||'protected';value[17]=r[13]||'';
 if(r[8]==='open'&&(!value[9]||r[10]<value[9])){value[8]=r[9];value[9]=r[10];}
 if(!value[11]||r[10]>value[11]){value[10]=r[9];value[11]=r[10];}
 if(r[8]==='close'){value[12]=r[9];value[13]=r[10];value[14]='Cierre confirmado';}
 if(index<0)append_(sheet,value);else write_(sheet,index+2,value);
}
function receivePbisEvent_(body){
 const e=validateEvent_(body),lock=LockService.getScriptLock();lock.waitLock(15000);
 try{const book=book_(),auth=ensureSheet_(book,'Autorizaciones',PBIS_HEADERS.auth),a=rows_(auth).find(r=>r[0]===key_(e.projectId,e.revision,e.userCode));
  if(!a||safe_(a[7])!==safe_(hash_(body.token)))throw Error('Acceso al registro no autorizado.');
  const mode=a[9]||'protected',centers=e.centers||(a[8]?[a[8]]:[]);if(mode==='excel'&&(e.schema!=='pbis.access.v2'||!centers.length))throw Error('Falta el centro consultado.');if(mode==='protected'&&a[8]&&(centers.length!==1||centers[0]!==a[8]))throw Error('El centro no coincide con el proyecto registrado.');
  const events=ensureSheet_(book,'Eventos',PBIS_HEADERS.events),sessions=ensureSheet_(book,'Sesiones',PBIS_HEADERS.sessions),existing=rows_(events),old=existing.find(r=>r[0]===e.eventId);if(old){old[7]='No enviado';old[11]=old[11]||'';old[12]=old[12]||'protected';old[13]=old[13]||(a[4]==='orientador'?'orientacion':a[3]);}
  let row=[e.eventId,e.projectId,e.revision,e.userCode,a[5],a[6],e.sessionId,'No enviado',e.type,e.clientTime,new Date().toISOString(),safe_(centers.join(' | ')),mode,a[4]==='orientador'?'orientacion':classroomLabel_(a[6])?a[6].slice(7):a[3]];

  if(old){if(JSON.stringify([...old.slice(0,10),...old.slice(11)])!==JSON.stringify([...row.slice(0,10),...row.slice(11)]))throw Error('Identificador de evento repetido con otro contenido.');row=old;}
  else{const previousSession=rows_(sessions).find(r=>r[0]===key_(e.projectId,e.revision,e.userCode)+'|'+e.sessionId);if(previousSession&&((previousSession[15]||'')!==row[11]||(previousSession[16]||'protected')!==row[12]))throw Error('Los datos de la consulta han cambiado: abre una sesión nueva.');const today=row[10].slice(0,10);if(existing.filter(r=>r[3]===e.userCode&&String(r[10]).startsWith(today)).length>=500)throw Error('Límite diario de esta cuenta alcanzado.');append_(events,row);}
  // Re-run on identical retry: repairs a session summary if its first write failed.
  writeSession_(sessions,row);return {ok:true,eventId:e.eventId,receivedAt:row[10]};
 }finally{lock.releaseLock();}
}
function doPost(request){let result;try{const content=request&&request.postData&&request.postData.contents;if(typeof content!=='string'||content.length>16384)throw Error('Solicitud demasiado grande.');result=receivePbisEvent_(JSON.parse(content));}catch(error){result={ok:false,error:'No se ha aceptado el registro. Revisa la conexión, el manifiesto y sus permisos.'};}return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return ContentService.createTextOutput(JSON.stringify({service:'PBIS access registry',version:2,readAccess:false})).setMimeType(ContentService.MimeType.JSON);}

function validCenter_(value){return typeof value==='string'&&value.trim().length>0&&value.length<=200&&!/[\x00-\x1f|]/.test(value);}
// Owner-only onboarding; token is an independent write capability, never a password.
function registerOrientationConnection(text){
 requireOwner_();if(typeof text!=='string'||text.length>4096)throw Error('Conexión no válida.');
 const c=JSON.parse(text),keys=['schema','endpoint','projectId','revision','userCode','username','token'];
 if(!c||Object.keys(c).sort().join(',')!==keys.sort().join(',')||c.schema!=='pbis.audit-connection.v1'||c.username!=='orientacion'||c.revision!==1||!uuid_(c.projectId)||!/^U-[a-f0-9-]{36}$/i.test(c.userCode)||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(c.endpoint)||!/^[A-Za-z0-9+/]{43}=$/.test(c.token))throw Error('Conexión no válida.');
 const lock=LockService.getScriptLock();lock.waitLock(15000);
 try{const sheet=ensureSheet_(book_(),'Autorizaciones',PBIS_HEADERS.auth),key=key_(c.projectId,1,c.userCode),row=[key,c.projectId,1,c.userCode,'orientador','','Equipo orientador',safe_(hash_(c.token)),'','excel'],old=rows_(sheet).find(r=>r[0]===key);if(old&&JSON.stringify([...old.slice(0,7),safe_(old[7]),...old.slice(8)])!==JSON.stringify(row))throw Error('La conexión ya existe con otros permisos.');if(!old)append_(sheet,row);return 'Conexión registrada. Descarga el archivo y consérvalo de forma privada.';}finally{lock.releaseLock();}
}
