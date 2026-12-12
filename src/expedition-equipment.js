(function(g){
'use strict';
const raw=[
 ['rifle','突击步枪','legacy',.62],
 ['shotgun','霰弹枪','legacy',.59],
 ['lmg','轻机枪','legacy',.69],
 ['sniper','狙击步枪','legacy',.70],
 ['rpg','RPG','legacy',.66],
 ['stinger','毒刺导弹','legacy',.68],
 ['grenade','手雷','throw',.71,3],
 ['revolver','左轮手枪','arcade',.66,6,2.0,6,34,.42,515],
 ['handcannon','重型手枪','arcade',.64,5,2.35,5,42,.56,565],
 ['bow','弓箭','arcade',.84,1,.76,5,27,.48,440],
 ['crossbow','弩','arcade',.84,1,1.4,4,45,.66,510],
 ['knife','小刀','melee',.74,1,0,0,24,.38],
 ['axe','斧头','melee',.75,1,0,0,43,.70]
];
const entries=Object.freeze(raw.map((x,i)=>Object.freeze({
 index:i, id:x[0],name:x[1],kind:x[2],scale:x[3],asset:'expedition-equipment-'+x[0],
 prop:'PROP-'+String(i+1).padStart(2,'0'),cap:x[4]??null,reload:x[5]??0,
 spare:x[6]??0,power:x[7]??0,delay:x[8]??0,speed:x[9]??0
})));
const gren=6;
// This runtime's existing full selector grants every catalog entry. Derive
// possession from that grant, never from the current slot or remaining ammo.
// When loadout selection is added, publish its explicit carried IDs here.
const legacyEquipmentIds=Object.freeze(entries.map(entry=>entry.id));
const amount=(value,fallback,max)=>Number.isInteger(value)&&value>=0?Math.min(value,max):fallback;
function initial(p,saved){
 const startAmmo=p.ammo.slice(0,6),startReserve=p.reserve.slice(0,6); let startGren=p.grenades;
 if(saved&&saved.schema===1)startGren=amount(saved.grenades,p.grenades,99);
 p.grenades=startGren;
 p.ammo=entries.map((e,i)=>i===gren?startGren:amount(saved?.ammo?.[i],i<6?startAmmo[i]:e.cap,i<6?startAmmo[i]:e.cap));
 p.reserve=entries.map((e,i)=>i===gren||e.kind==='melee'?0:amount(saved?.reserve?.[i],i<6?startReserve[i]:e.spare,999));
 p.weapon=amount(saved?.selected,0,entries.length-1);p.reload=0;p.reloadWeapon=null;p.reloadTotal=0;
 p.expeditionEquipment=true;
 p.ownedEquipmentIds=legacyEquipmentIds;
}
function save(p){
 if(!p?.expeditionEquipment)return null;
 return {schema:1,selected:p.weapon,ammo:p.ammo.slice(0,entries.length),reserve:p.reserve.slice(0,entries.length),grenades:p.grenades};
}
function set(p,i){
 if(!p?.expeditionEquipment||!Number.isInteger(i)||!entries[i])return false;
 p.weapon=i;return true;
}
function cycle(p,step){return set(p,(p.weapon+step+entries.length)%entries.length);}
function describe(p,i){
 const e=entries[i];return e.kind==='melee'?'近战 · 无弹药':e.kind==='throw'?String(p.grenades)+' 枚':p.ammo[i]+' / '+p.reserve[i];
}
g.ExpeditionEquipment=Object.freeze({entries,gren,initial,save,set,cycle,describe});
})(globalThis);
