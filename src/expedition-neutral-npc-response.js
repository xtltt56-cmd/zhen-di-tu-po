(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ExpeditionNeutralNpc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const VERSION = 1;
  const FIREARM_IDS = Object.freeze(['rifle', 'shotgun', 'lmg', 'sniper', 'revolver', 'handcannon']);
  const GEAR = Object.freeze(['bow', 'axe', 'pistol']);
  const ROLES = Object.freeze(['civilian', 'villager', 'shopkeeper', 'scavenger', 'police', 'patrol', 'infected', 'military-ally', 'military-enemy']);
  const countIsKnown = x => Number.isSafeInteger(x) && x >= 0;
  const validKey = x => (typeof x === 'string' && x.length > 0) || Number.isSafeInteger(x);
  const FIREARM_STATUS = Object.freeze({ ARMED: 'armed', UNARMED: 'unarmed', UNKNOWN: 'unknown' });

  function weaponStatus(player, entries) {
    if (!player || typeof player !== 'object') return FIREARM_STATUS.UNKNOWN;
    // Only set this field through an integration with authoritative ownership.
    const owned = player.ownedEquipmentIds;
    if (owned !== undefined && owned !== null) {
      if (!Array.isArray(owned) && !(owned instanceof Set)) return FIREARM_STATUS.UNKNOWN;
      const ids = new Set(owned);
      if ([...ids].some(id => typeof id !== 'string' || !id.length)) return FIREARM_STATUS.UNKNOWN;
      return FIREARM_IDS.some(id => ids.has(id)) ? FIREARM_STATUS.ARMED : FIREARM_STATUS.UNARMED;
    }
    if (!Array.isArray(entries) || !player.ammo || !player.reserve) return FIREARM_STATUS.UNKNOWN;
    const allowedIndices = new Set();
    for (const id of FIREARM_IDS) {
      const matches = entries.filter(entry => entry?.id === id);
      const index = matches[0]?.index;
      if (matches.length !== 1 || !countIsKnown(index) || allowedIndices.has(index)) {
        continue;
      }
      allowedIndices.add(index);
      const mag = player.ammo[index], stock = player.reserve[index];
      if ((countIsKnown(mag) && mag > 0) || (countIsKnown(stock) && stock > 0)) return FIREARM_STATUS.ARMED;
    }
    // Missing inventory: zero ammo is not proof that no gun is carried.
    return FIREARM_STATUS.UNKNOWN;
  }

  function roll(seed, id, purpose) {
    const text = JSON.stringify([VERSION, seed, id, purpose]);
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    h = Math.imul(h ^ h >>> 16, 0x21f0aaad);
    h = Math.imul(h ^ h >>> 15, 0x735a2d97);
    return ((h ^ h >>> 15) >>> 0) / 0x100000000;
  }

  function profile(seed, { id, role, canDefend, gear } = {}) {
    if (!countIsKnown(seed) || seed > 0xffffffff || !validKey(id) || !ROLES.includes(role)) {
      throw new TypeError('A world seed, stable NPC ID and known neutral role are required');
    }
    if (gear !== undefined && gear !== null && !GEAR.includes(gear)) throw new TypeError('Unknown NPC gear profile');
    const isScavenger = role === 'scavenger';
    const gearRoll = roll(seed, id, 'gear');
    const defaultGear = role === 'police' ? 'pistol' :
      isScavenger ? (gearRoll < 0.53 ? 'bow' : gearRoll < 0.90 ? 'axe' : 'pistol') : null;
    return Object.freeze({
      id, role, gear: role === 'police' ? 'pistol' : gear === undefined ? defaultGear : gear,
      canDefend: canDefend === undefined ? ['scavenger', 'police', 'patrol'].includes(role) : canDefend === true,
      opportunist: isScavenger && roll(seed, id, 'opportunist') < 0.15,
    });
  }

  function decide(npc, context = {}) {
    const { threat, playerId } = context;
    const actualThreat = threat?.nearby === true && validKey(threat.id) && threat.id !== npc.id;
    const neutral = (action, targetId = null) => ({ stance: 'neutral', action, targetId, gear: npc.gear });
    // Threat is a caller-validated pending hazard/hostile actor, not just a nearby player.
    if (actualThreat) {
      if (threat.imminent !== true) return neutral('fear', threat.id);
      return neutral(npc.canDefend ? 'defend' : 'flee', threat.id);
    }
    if (npc.role === 'scavenger' && npc.opportunist && npc.canDefend && npc.gear &&
        context.protectedSite === false && context.playerNearby === true && context.playerOnFoot === true &&
        context.playerWeaponStatus === FIREARM_STATUS.UNARMED && validKey(playerId) && playerId !== npc.id) {
      return { stance: 'hostile', action: 'engage', targetId: playerId, gear: npc.gear };
    }
    return neutral('idle');
  }

  const civilians = ['civilian', 'villager', 'shopkeeper'];
  const security = ['police', 'patrol', 'military-ally', 'military-enemy'];
  // A relationship is directional: a resident can flee a scavenger without becoming hostile.
  function encounter(actor, other, wasAttacked = false) {
    const a=actor?.role,b=other?.role;
    if (!ROLES.includes(a)||!ROLES.includes(b)||actor.id===other.id||a===b) return 'ignore';
    if(a==='infected') return 'engage';
    if(b==='infected') return security.includes(a)||a==='scavenger'?'engage':'flee';
    if(a==='police'&&b==='scavenger') return 'engage';
    if(a==='scavenger'&&civilians.includes(b)) return 'engage';
    if((a==='military-ally'&&b==='military-enemy')||(a==='military-enemy'&&b==='military-ally')) return 'engage';
    if(wasAttacked) return actor.canDefend?'defend':'flee';
    if(civilians.includes(a)&&b==='scavenger') return 'flee';
    return 'ignore';
  }
  function pickEncounter(actor, neighbors) {
    return neighbors.flatMap(entry=>{
      if(!entry.visible||!Number.isFinite(entry.distance)||entry.distance<0) return [];
      const action=encounter(actor,entry.profile,entry.retaliation);
      if(action==='ignore') return [];
      return [{id:entry.profile.id,action,distance:entry.distance,
        priority:entry.retaliation?0:entry.profile.role==='infected'?1:2}];
    }).sort((a,b)=>a.priority-b.priority||a.distance-b.distance||String(a.id).localeCompare(String(b.id)))[0]||null;
  }
  return Object.freeze({ VERSION, FIREARM_IDS, FIREARM_STATUS, GEAR, ROLES, weaponStatus, profile, decide, encounter, pickEncounter });
});
