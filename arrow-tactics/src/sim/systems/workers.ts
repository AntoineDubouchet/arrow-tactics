import { WORKER_AUTO_RETRY_SECONDS, WORKER_IDLE_SECONDS } from '../../data/hero';
import type { NodeResource } from '../../config/resourceNodes';
import type { Entity } from '../entity';
import { harvestSourceSaturated } from '../harvestStands';
import { canGather, resetNavigation } from '../orders';
import { areAllied } from '../relations';
import { cargoWork, type CargoEvent } from './cargo';
import { constructSite, nextBuildOrder, repairAtSite, syncRepairJob, workGoal, type HeroEvent, type HeroWorkContext } from './hero';

/**
 * Villageois (2026-11-03, unite economique) : apres movementSystem, sa
 * recolte, ses tas et ses depots passent par le cargo economique partage
 * avec le Heros (sim/systems/cargo.ts) ; tout autre ordre de travail lui est
 * refuse (sim/orders.ts). Un Villageois mort perd son cargo (deathSystem du
 * monde). Aucune attaque : degats 0, aggro 0 (data/units.ts).
 *
 * AUTONOMIE (2026-11-05, decision d'Antoine) : un Villageois reellement
 * inactif — en Garde, sans ordre du joueur, sans boucle de cargo (recolte,
 * depot, retour), sans geste — pendant plus de WORKER_IDLE_SECONDS se
 * choisit seul une source a recolter :
 *  - parmi les ressources (bois, pierre, or ; nourriture depuis le 2026-11-22, G64) qui ont au moins une source
 *    valide ET VISIBLE (quantite > 0, outil, HeroWorkContext.isVisible :
 *    le brouillard de guerre du jeu, 2026-11-05 ; une ressource sans source
 *    visible ne participe pas au minimum, l'autonomie ne revele rien),
 *    la MOINS travaillee par les autres Villageois du camp (compte :
 *    harvest, deposit ou pickup dont la boucle revient a une source de
 *    cette ressource ; jamais le Heros ni un Villageois libre) ;
 *  - a egalite, celle dont une source visible valide est la plus proche ;
 *    a egalite encore, l'identifiant de source le plus bas. Aucun hasard :
 *    deterministe. La visibilite ne compte qu'au CHOIX : une source qui
 *    repasse dans le brouillard ne fait pas lacher le travail en cours.
 * Une fois affecte, il garde son cycle (plein -> depot -> retour) jusqu'a
 * redevenir inactif : aucun reequilibrage permanent. Tout ordre du joueur
 * reste prioritaire (il n'est jamais annule ici) ; un ordre manuel termine
 * rend le Villageois autonome apres WORKER_IDLE_SECONDS. Sans source valide,
 * ou si la source choisie n'a rien donne (injoignable) : il reste inactif et
 * reessaie apres WORKER_AUTO_RETRY_SECONDS, en evitant cette source — pas de
 * recherche a chaque pas, pas de boucle de pathfinding. Une source dont tous les
 * emplacements de travail sont pris (G50, sim/harvestStands.ts) n'est pas
 * proposee : il en cherche une autre, visible.
 */
export function workerSystem(entities: Entity[], work: HeroWorkContext, dt: number, events: CargoEvent[], heroEvents: HeroEvent[]): void {
  const byId = new Map(entities.map((e) => [e.id, e]));
  for (const e of entities) {
    const w = e.worker;
    if (!w) continue;
    // Reparation (2026-11-08, memes regles que le Heros, sim/systems/hero.ts) :
    // suivi avant le travail, mort comprise (budget rendu par l'orchestration).
    syncRepairJob(e, w, heroEvents);
    if (!e.alive) continue;
    const goal = workGoal(e, work, byId);
    const handled = cargoWork(e, goal, work, entities, dt, events);
    if (!handled && e.order.type === 'repair') {
      // Batiment perdu ou deja intact : Garde ; au contact : PV rendus.
      if (!goal) e.order = { type: 'guard' };
      if (goal && goal.reached && e.tauntSourceId === null) repairAtSite(e, w, goal.target!, dt, heroEvents);
      else { w.working = null; w.workTimer = 0; }
    } else if (!handled && e.order.type === 'build') {
      // Construction (2026-11-05, G46) : memes regles que le Heros
      // (sim/systems/hero.ts constructSite) ; chantier detruit : Garde ; termine
      // par un autre constructeur (G48) : il enchaine.
      if (!goal) {
        const site = byId.get(e.order.targetEntityId);
        e.order = site?.alive && !site.construction ? nextBuildOrder(e, site, entities, work) : { type: 'guard' };
      }
      if (goal && goal.reached && e.tauntSourceId === null) constructSite(e, w, goal.target!, entities, work, dt, heroEvents);
      else { w.working = null; w.workTimer = 0; }
    } else if (!handled) {
      w.working = null;
      w.workTimer = 0;
    }
    if (w.working === 'chop' || w.working === 'mine' || w.working === 'forage') w.autoWorked = true;
    // Un ordre qui n'est ni la source choisie seul, ni la boucle de cargo
    // (depot, retour), ni le repos vient du joueur ou d'une source voisine :
    // la source autonome n'est plus la notre.
    const order = e.order;
    if (w.autoNodeId !== null && !(order.type === 'guard' || order.type === 'deposit' || (order.type === 'harvest' && order.nodeId === w.autoNodeId))) w.autoNodeId = null;
    const idle = order.type === 'guard' && w.working === null && e.cargo?.returnTo === null;
    if (!idle) {
      w.idleSeconds = 0;
      continue;
    }
    w.idleSeconds += dt;
    if (w.autoRetryIn > 0) w.autoRetryIn = Math.max(0, w.autoRetryIn - dt);
    if (w.idleSeconds < WORKER_IDLE_SECONDS || w.autoRetryIn > 0) continue;
    // Source choisie seul qui n'a rien donne (injoignable, finie en chemin) :
    // evitee a cet essai, et pas avant WORKER_AUTO_RETRY_SECONDS.
    const avoid = w.autoNodeId !== null && !w.autoWorked ? w.autoNodeId : null;
    if (avoid !== null) {
      w.autoNodeId = null;
      w.autoRetryIn = WORKER_AUTO_RETRY_SECONDS;
    }
    const nodeId = chooseWork(e, entities, work, avoid);
    w.idleSeconds = 0;
    if (nodeId === null) {
      w.autoRetryIn = WORKER_AUTO_RETRY_SECONDS;
      continue;
    }
    e.order = { type: 'harvest', nodeId };
    resetNavigation(e);
    w.autoNodeId = nodeId;
    w.autoWorked = false;
    w.autoRetryIn = 0;
  }
}

/** Rayon (cases) autour du drapeau ou chercher une source du meme type quand celle du ralliement est
 *  epuisee : celui de la source voisine d'un Villageois (sim/systems/cargo.ts, WORKER_NEXT_NODE_RADIUS). */
const RALLY_NEXT_NODE_RADIUS = 6;

/**
 * Source a recolter pour une unite CAPABLE DE RECOLTER (sim/orders.ts, canGather : Villageois, Heros) qui SORT
 * d'un batiment dont le ralliement est pose sur une source (2026-11-23, RallyPoint.node), ou null (elle marche
 * alors vers le drapeau ; un Villageois retrouve ensuite son autonomie, un Heros reste en Garde) :
 *  - la source du ralliement, si elle existe encore, n'est pas epuisee et s'exploite (meme si tous ses
 *    emplacements sont pris : le report d'un ordre de recolte vers une voisine du meme type, a l'arrivee,
 *    reste celui de movementSystem / sim/harvestStands.ts) ;
 *  - sinon la source du MEME TYPE la plus proche du drapeau, a RALLY_NEXT_NODE_RADIUS cases, encore
 *    exploitable, VISIBLE (HeroWorkContext.isVisible : le ralliement ne revele ni ne choisit rien de cache) et
 *    non saturee ; egalite : l'id le plus bas. Une seule recherche, a la sortie : aucune boucle.
 * Deterministe, aucun hasard.
 */
export function rallyHarvestNode(e: Entity, rally: { x: number; z: number; node: { id: number; resource: NodeResource } }, entities: readonly Entity[], work: HeroWorkContext): number | null {
  if (!canGather(e) || !work.canHarvest(rally.node.resource)) return null;
  const node = work.nodes.get(rally.node.id);
  if (node && node.resource === rally.node.resource && (work.nodeAmounts.get(node.id) ?? 1) > 0) return node.id;
  let best: number | null = null;
  let bestD = RALLY_NEXT_NODE_RADIUS;
  for (const n of work.nodes.values()) {
    if (n.resource !== rally.node.resource || (work.nodeAmounts.get(n.id) ?? 1) <= 0 || !work.isVisible(n.x, n.z)) continue;
    const d = Math.hypot(n.x - rally.x, n.z - rally.z);
    if (!(d < bestD - 1e-9 || (Math.abs(d - bestD) <= 1e-9 && (best === null || n.id < best)))) continue;
    if (n.block && harvestSourceSaturated(e, n.id, entities, work)) continue;
    best = n.id;
    bestD = d;
  }
  return best;
}

/** Ressources de l'autonomie : la nourriture (buissons de baies, 2026-11-22, G64) s'ajoute a la meme regle
 *  (la moins travaillee, puis la plus proche) ; en dernier, l'ordre des egalites d'avant ne change pas. */
const WORK_RESOURCES: readonly NodeResource[] = ['wood', 'stone', 'gold', 'food'];

/** Ressource travaillee par un Villageois engage dans sa boucle : recolte
 *  en cours ou a venir, depot ou tas dont la boucle revient a une source ;
 *  null pour un Villageois libre ou sur une tache sans source. */
function workedResource(e: Entity, work: HeroWorkContext): NodeResource | null {
  const order = e.order;
  const back = e.cargo?.returnTo ?? null;
  if (order.type === 'harvest') return work.nodes.get(order.nodeId)?.resource ?? null;
  if (order.type === 'pickup') return work.piles[order.pileId]?.resource ?? null;
  if (order.type === 'deposit' && back) {
    if (back.kind === 'node') return work.nodes.get(back.nodeId)?.resource ?? null;
    return work.piles[back.pileId]?.resource ?? null;
  }
  return null;
}

/** Source a recolter pour le Villageois inactif `e` (voir en-tete), ou null
 *  sans aucune source valide et visible. `avoid` : source a ne pas reprendre. */
export function chooseWork(e: Entity, entities: readonly Entity[], work: HeroWorkContext, avoid: number | null = null): number | null {
  const counts = new Map<NodeResource, number>(WORK_RESOURCES.map((r) => [r, 0]));
  for (const o of entities) {
    if (o === e || !o.alive || !o.worker || !areAllied(o.team, e.team)) continue;
    const r = workedResource(o, work);
    if (r !== null) counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  // Source valide la plus proche de chaque ressource (egalite : id le plus bas).
  const nearest = new Map<NodeResource, { id: number; d: number }>();
  for (const n of work.nodes.values()) {
    if (n.id === avoid || (work.nodeAmounts.get(n.id) ?? 1) <= 0 || !work.canHarvest(n.resource) || !work.isVisible(n.x, n.z)) continue;
    const d = Math.hypot(n.x - e.x, n.z - e.z);
    const best = nearest.get(n.resource);
    if (best && !(d < best.d - 1e-9 || (Math.abs(d - best.d) <= 1e-9 && n.id < best.id))) continue;
    // Tous ses emplacements sont pris (G50) : indisponible pour ce choix.
    if (n.block && harvestSourceSaturated(e, n.id, entities, work)) continue;
    nearest.set(n.resource, { id: n.id, d });
  }
  let chosen: { id: number; d: number; count: number } | null = null;
  for (const r of WORK_RESOURCES) {
    const best = nearest.get(r);
    if (!best) continue;
    const count = counts.get(r) ?? 0;
    if (!chosen || count < chosen.count || (count === chosen.count && (best.d < chosen.d - 1e-9 || (Math.abs(best.d - chosen.d) <= 1e-9 && best.id < chosen.id)))) chosen = { id: best.id, d: best.d, count };
  }
  return chosen ? chosen.id : null;
}
