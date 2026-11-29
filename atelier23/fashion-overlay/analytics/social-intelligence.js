// Transparent signal analysis. Counts page-load visit IDs, not people.
// Likes are engagement events; they are never treated as bookings or sales.
export const PRODUCTS=["navy","grey","black","ivory","travel-navy","travel-black"];
const positiveLike=new Set(["like_on","like_repeat"]);
const signal=(row,type,intent)=>row.type===type&&(!intent||row.intent===intent);
const visitsOf=rows=>new Set(rows.map(r=>r.visit));
const countVisits=(rows,predicate)=>visitsOf(rows.filter(predicate)).size;
const countEvents=(rows,predicate)=>rows.filter(predicate).length;
function validRows(rows){
 return (Array.isArray(rows)?rows:[]).filter(r=>r&&typeof r.visit==="string"&&Number.isFinite(r.ts)&&r.ts>=0&&typeof r.type==="string");
}
function journey(rows){
 const grouped=new Map();
 rows.forEach((row,index)=>{if(!grouped.has(row.visit))grouped.set(row.visit,[]);grouped.get(row.visit).push({row,index})});
 let exposed=0,selected=0,booking=0;
 for(const events of grouped.values()){
  events.sort((a,b)=>a.row.ts-b.row.ts||a.index-b.index);
  const exposure=events.findIndex(({row})=>row.type==="film_view"||row.type==="look_view");
  if(exposure<0)continue;
  exposed++;
  const choice=events.findIndex(({row},i)=>i>exposure&&row.type==="look_selected");
  if(choice<0)continue;
  selected++;
  if(events.some(({row},i)=>i>choice&&row.type==="booking_click"))booking++;
 }
 return [
  {id:"exposure",label:"Посмотрели ролик или образ",visits:exposed},
  {id:"selection",label:"Выбрали образ после просмотра",visits:selected},
  {id:"fitting",label:"Перешли к форме примерки",visits:booking}
 ];
}
export function buildSocialIntelligence(input){
 const rows=validRows(input);
 const likes=r=>signal(r,"reaction")&&positiveLike.has(r.intent);
 const saves=r=>signal(r,"reaction","save_on");
 const totals={
  observedVisits:visitsOf(rows).size,
  exposureVisits:countVisits(rows,r=>r.type==="film_view"||r.type==="look_view"),
  likeVisits:countVisits(rows,likes),
  likeTaps:countEvents(rows,likes),
  repeatLikeTaps:countEvents(rows,r=>signal(r,"reaction","like_repeat")),
  saveVisits:countVisits(rows,saves),
  saveAdds:countEvents(rows,saves),
  shareMenuVisits:countVisits(rows,r=>r.type==="share_click"),
  shareMenuOpens:countEvents(rows,r=>r.type==="share_click"),
  copiedVisits:countVisits(rows,r=>r.type==="link_copied"),
  copiedLinks:countEvents(rows,r=>r.type==="link_copied"),
  webShareResolvedVisits:countVisits(rows,r=>r.type==="share_resolved"),
  webShareResolved:countEvents(rows,r=>r.type==="share_resolved"),
  selectedVisits:countVisits(rows,r=>r.type==="look_selected"),
  bookingIntentVisits:countVisits(rows,r=>r.type==="booking_click"),
  bookingClicks:countEvents(rows,r=>r.type==="booking_click")
 };
 const products=PRODUCTS.map(id=>{
  const own=rows.filter(r=>r.target===id);
  return {
   id,
   exposureVisits:countVisits(own,r=>r.type==="look_view"),
   likeVisits:countVisits(own,likes),
   likeTaps:countEvents(own,likes),
   repeatLikeTaps:countEvents(own,r=>signal(r,"reaction","like_repeat")),
   saveVisits:countVisits(own,saves),
   shareMenuVisits:countVisits(own,r=>r.type==="share_click"),
   copiedVisits:countVisits(own,r=>r.type==="link_copied"),
   selectedVisits:countVisits(own,r=>r.type==="look_selected"),
   bookingIntentVisits:countVisits(own,r=>r.type==="booking_click")
  };
 });
 const ranked=[...products].sort((a,b)=>b.bookingIntentVisits-a.bookingIntentVisits||b.selectedVisits-a.selectedVisits||b.saveVisits-a.saveVisits||b.likeVisits-a.likeVisits||b.exposureVisits-a.exposureVisits||PRODUCTS.indexOf(a.id)-PRODUCTS.indexOf(b.id));
 return {
  source:"local_browser",
  unit:"page_load_visits",
  totals,
  journey:journey(rows),
  products,
  ranking:ranked,
  verifiedOutcomes:{confirmedBookings:null,attendedFittings:null,purchases:null,revenue:null,source:"not_connected"},
  definitions:{
   like:"Like taps, including repeats; likeVisits deduplicates within one page-load visit.",
   save:"A local add-to-favourites action; it is not account-synced.",
   share:"share_click means the share sheet opened; link copy and Web Share resolution are separate events.",
   selection:"look_selected means the visitor selected a look in the demo.",
   fitting:"booking_click means a click to the fitting form, not a confirmed appointment.",
   sales:"Bookings, attendance, purchases and revenue require a verified booking/CRM/POS source."
  }
 };
}
