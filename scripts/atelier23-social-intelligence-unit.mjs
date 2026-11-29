import assert from "node:assert/strict";
import {makeTracker,readLog} from "../atelier23/fashion-overlay/analytics.js";
import {buildSocialIntelligence,PRODUCTS} from "../atelier23/fashion-overlay/analytics/social-intelligence.js";
function fixture(visit,events){
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const track=makeTracker(storage,visit);
 for(const [type,details] of events)assert.equal(track(type,details),true,type);
 return readLog(storage).rows;
}
const rows=[
 ...fixture("visit-a",[
  ["film_view",{target:"film"}],["look_view",{target:"navy"}],
  ["reaction",{target:"navy",intent:"like_on"}],
  ["reaction",{target:"navy",intent:"like_repeat"}],
  ["reaction",{target:"navy",intent:"like_repeat"}],
  ["reaction",{target:"navy",intent:"save_on"}],
  ["share_click",{target:"navy"}],["link_copied",{target:"navy"}],
  ["share_resolved",{target:"navy"}],["occasion_selected",{target:"navy"}],
  ["look_selected",{target:"navy"}],["booking_click",{target:"navy"}],
  ["booking_click",{target:"navy"}]
 ]),
 ...fixture("visit-b",[
  ["look_view",{target:"grey"}],["reaction",{target:"grey",intent:"like_on"}],
  ["reaction",{target:"grey",intent:"save_on"}],["look_selected",{target:"grey"}],
  ["booking_click",{target:"grey"}]
 ]),
 ...fixture("visit-c",[
  ["film_view",{target:"film"}],["booking_click",{target:"film"}]
 ]),
 ...fixture("visit-d",[
  ["look_view",{target:"black"}],["reaction",{target:"black",intent:"like_off"}],
  ["reaction",{target:"black",intent:"save_on"}],["reaction",{target:"black",intent:"save_off"}]
 ])
];
const result=buildSocialIntelligence(rows),t=result.totals;
assert.equal(result.source,"local_browser");assert.equal(result.unit,"page_load_visits");
assert.deepEqual([t.observedVisits,t.exposureVisits],[4,4]);
assert.deepEqual([t.likeVisits,t.likeTaps,t.repeatLikeTaps],[2,4,2]);
assert.deepEqual([t.saveVisits,t.saveAdds],[3,3]);
assert.deepEqual([t.shareMenuVisits,t.shareMenuOpens,t.copiedVisits,t.copiedLinks,t.webShareResolvedVisits,t.webShareResolved],[1,1,1,1,1,1]);
assert.deepEqual([t.selectedVisits,t.bookingIntentVisits,t.bookingClicks],[2,3,4]);
assert.deepEqual(result.journey.map(x=>x.visits),[4,2,2],"journey only counts ordered exposure → selection → booking");
assert.deepEqual(result.verifiedOutcomes,{confirmedBookings:null,attendedFittings:null,purchases:null,revenue:null,source:"not_connected"});
const navy=result.products.find(x=>x.id==="navy"),grey=result.products.find(x=>x.id==="grey"),black=result.products.find(x=>x.id==="black");
assert.deepEqual([navy.likeVisits,navy.likeTaps,navy.repeatLikeTaps,navy.saveVisits,navy.selectedVisits,navy.bookingIntentVisits],[1,3,2,1,1,1]);
assert.equal(grey.likeVisits,1);assert.equal(grey.likeTaps,1);assert.equal(black.likeVisits,0);
assert.equal(result.ranking[0].id,"navy");assert.equal(result.products.length,PRODUCTS.length);
const strongerIntent=buildSocialIntelligence([...rows,
 {type:"look_view",visit:"visit-e",ts:1,target:"grey"},
 {type:"look_selected",visit:"visit-e",ts:2,target:"grey"},
 {type:"booking_click",visit:"visit-e",ts:3,target:"grey"}
]);
assert.equal(strongerIntent.ranking[0].id,"grey","one extra downstream intent visit outranks more repeat likes");
assert.equal(buildSocialIntelligence([]).totals.likeTaps,0);
assert.equal(buildSocialIntelligence([{type:"booking_click",visit:"fake",ts:1,target:"navy"}]).verifiedOutcomes.purchases,null);
assert.equal(buildSocialIntelligence([{type:"reaction",intent:"like_on",visit:"fake",ts:1,target:"navy"}]).verifiedOutcomes.confirmedBookings,null);
const reordered=buildSocialIntelligence([
 {type:"look_selected",visit:"x",ts:1,target:"navy"},
 {type:"booking_click",visit:"x",ts:2,target:"navy"},
 {type:"look_view",visit:"x",ts:3,target:"navy"}
]);
assert.deepEqual(reordered.journey.map(x=>x.visits),[1,0,0],"events before exposure must not be retroactively attributed");
console.log("PASS REACTION-005: repeated likes vs unique visits, saves, share signals, ordered intent, per-product ranking and no inferred sales");
