import { readFile } from 'node:fs/promises';

// Keep the published demo intact. The server renders the same current design,
// but swaps out its local data layer and mutation handlers. Fail if the source
// changes unexpectedly rather than silently reverting to demonstration writes.
export async function buildFrontend(nonce) {
  let html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const adapter=await readFile(new URL('./client.js',import.meta.url),'utf8');
  const swap=(from,to)=>{if(!html.includes(from))throw new Error('Frontend source changed: '+from.slice(0,90));html=html.replace(from,to);};
  const between=(from,end,to)=>{const a=html.indexOf(from),b=html.indexOf(end,a+from.length);if(a<0||b<0)throw new Error('Frontend range changed: '+from);html=html.slice(0,a)+to+html.slice(b);};
  between('const initial={bookings:[]','const read=',"const initial={bookings:[],mine:[],occupied:[],blocks:[],programs:[],extras:[],masters:[],rate:0,open:10,close:23,maxGuests:8,minHours:2,maxHours:6,cancelHours:24,enabled:false,lastDate:'',consentVersion:'draft',consentDocument:''};\n");
  between('const read=(k,fallback)=>','const emptyDraft=',"const read=(k,fallback)=>{if(k!=='kult-draft')return fallback;try{return JSON.parse(sessionStorage.getItem('kult-real-draft')||'null')??fallback}catch{return fallback}};\nconst write=(k,v)=>{if(k!=='kult-draft')return false;try{const {contact,...safe}=v;sessionStorage.setItem('kult-real-draft',JSON.stringify(safe));return true}catch{return false}};\nlet store=structuredClone(initial);\nconst persist=()=>{throw new Error('Local writes are disabled in server mode')};\n");
  swap('const today=()=>iso(new Date());',"const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());");
  swap('const nextDay=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};',"const nextDay=n=>new Date(Date.parse(today()+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);");
  between('function availability(s,d,h,ignore){','const contactError=',"function availability(s,d,h,ignore){if(!s.enabled||d.date<today()||d.date>s.lastDate||h<s.open||h+d.duration>s.close||d.duration<s.minHours||d.duration>s.maxHours||new Date(d.date+'T'+time(h)+':00+03:00')<=new Date())return 'unavailable';if(s.occupied.some(b=>b.kind==='block'&&b.date===d.date&&overlaps(h,h+d.duration,b.start,b.end)))return 'unavailable';if(s.occupied.some(b=>b.kind==='booking'&&(!ignore||b.id!==ignore)&&b.date===d.date&&overlaps(h,h+d.duration,b.start,b.end)))return 'busy';return 'free'}\n");
  between('const canModify=(b,s)=>','const statusLabel=',"const canModify=(b,s)=>b.status==='confirmed'&&new Date(b.date+'T'+time(b.start)+':00+03:00').getTime()-Date.now()>=s.cancelHours*3600000;\n");
  swap("const statusLabel={confirmed:'Подтверждена',pending:'Ожидает',cancelled:'Отменена',completed:'Завершена'};","const statusLabel={confirmed:'Подтверждена',cancelled:'Отменена',completed:'Завершена',no_show:'Не состоялась'};");
  swap("let user=read('kult-user',null), users=read('kult-users',[]);","let user=null, users=[];");
  swap('const userBookings=()=>store.bookings.filter(b=>user&&b.contact.email.toLowerCase()===user.email.toLowerCase());','const userBookings=()=>store.mine||[];');
  swap('const getBooking=id=>store.bookings.find(b=>b.id===id);','const getBooking=id=>[...store.bookings,...store.mine,...(lastBooking?[lastBooking]:[])].find(b=>b.id===id);');
  swap("const demo='<div class=\"demo\">Демонстрационные данные. Стоимость, состав услуг и доступность не являются действующим предложением комплекса.</div>';","const demo='';");
  swap('<div class="demo" style="max-width:330px">Программы и тарифы ниже — демонстрационные.</div>','');
  swap(' минут · демо</span>',' минут</span>');
  swap('<p class="micro muted">Профили мастеров демонстрационные.</p>','');
  swap('Администрирование · демо','Администрирование');
  swap('Демонстрационный прототип · данные и изображения иллюстративные','Изображения иллюстративные');
  swap('Тестовое бронирование · оплата не производится.','Оплата на сайте пока не производится.');
  swap(' гостей (демо-ограничение)',' гостей');
  swap('[2,3,4,5,6].map(n=>','Array.from({length:store.maxHours-store.minHours+1},(_,i)=>i+store.minHours).map(n=>');
  swap('Укажите контакты для подтверждения записи. В прототипе используйте тестовые данные.','Укажите контакты для подтверждения записи.');
  swap('<div class="demo" style="margin-top:14px">Информация хранится только в этом браузере. Не вводите реальные персональные данные в демонстрационный прототип.</div>','');
  swap('Я понимаю, что это демонстрационная запись. Перенос или отмена в прототипе — не позднее чем за ','Я подтверждаю параметры визита. Перенос или отмена — не позднее чем за ');
  swap('Демонстрационная запись','Бронирование подтверждено');
  swap(' сохранена в этом браузере. Оплата и отправка уведомлений не выполнялись.',' подтверждена. Сохраните номер записи.');
  swap('Демонстрационный режим · доступ открыт для проверки сценариев.','Управление расписанием, клиентами и услугами.');
  swap(' Данные только из локального демо-хранилища.','');
  swap("new Date(b.date+'T'+time(b.start)+':00')>new Date()", "new Date(b.date+'T'+time(b.start)+':00+03:00')>new Date()");
  // The old action handler is retained only for visual controls, never for writes.
  // Remove its original form-submit implementation and boot code in server mode.
  between("document.addEventListener('submit',e=>{",'if(window.addEventListener&&!matchMedia',adapter+'\nvoid bootLive();\n');
  html=html.replaceAll('<script>','<script nonce="'+nonce+'">');
  return html;
}
