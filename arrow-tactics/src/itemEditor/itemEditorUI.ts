import * as THREE from 'three';
import { EQUIPMENT, EQUIPMENT_ARCHETYPES, EQUIPMENT_SLOT_ORDER, EQUIPMENT_SLOTS, EQUIPMENT_STAT_DEFS, EQUIPMENT_TYPES, ITEM_EFFECT_ORDER, ITEM_EFFECTS, RARITIES, RARITY_ORDER, type EquipmentDef, type EquipmentStatKey, type ItemEffectId, type TriggeredEffect } from '../data/equipment';
import { describeEquipment } from '../run/heroEquipment';
import { configFromEntry, type BodySlot, type WorkshopConfig } from '../workshop/workshopConfig';
import { loadCatalogue, WorkshopModel, type LoadedCatalogue } from '../workshop/workshopModel';
import { WorkshopStage } from '../workshop/workshopStage';
import { HEROES } from '../data/heroes';
import { createSlotIcon } from '../ui/slotIcons';
import { cleanItem, defaultEffect, defaultItem, exportItem, importItem, itemIdFromName } from './itemEditorConfig';
import { ARROW_STYLE_LIMITS, FIREBALL_STYLE_LIMITS, PROJECTILE_STYLE_LABELS, PROJECTILE_STYLE_ORDER, defaultProjectileStyles, parseProjectileStyles, serializeProjectileStyles, type ArrowStyle, type FireballStyle, type ProjectileStyleId, type ProjectileStyleSet } from '../data/projectileStyles';
import { buildArrowMesh, projectileStyles, setProjectileStyles } from '../render/projectileStyles';
import { buildBallistaBoltPreview } from '../render/playerArrowView';
import { FireballView } from '../render/fireballView';
import { surfaceY } from '../render/terrainSurface';

/**
 * Editeur d'items (2026-11-02, outil interne, menu principal) : compose un
 * equipement du Heros sans code — nom, description, rarete, type,
 * emplacement, visuel (source, piece, echelle, rotation, decalage), stats,
 * effets, valeur de vente — avec un apercu du Paladin qui le porte. Reutilise
 * l'Atelier : scene (WorkshopStage), composition (WorkshopModel), preset du
 * Heros (catalogue, units.json) et placement des objets tenus. Export :
 * `{ "<id>": <item> }` (data/equipment.ts, EQUIPMENT), copie, fichier JSON,
 * rechargement d'un texte colle.
 */
const SOURCES = [
  { id: 'western_kingdoms', label: 'Humains (Western Kingdoms)' },
  { id: 'barbarian', label: 'Barbares' },
] as const;

/** Type propose a chaque emplacement (modifiable ensuite). */
const SLOT_TYPES: Readonly<Record<EquipmentDef['slot'], EquipmentDef['type']>> = {
  mainHand: 'weapon',
  offHand: 'offhand',
  shield: 'shield',
  helmet: 'armor',
  shoulders: 'armor',
  chest: 'armor',
  arms: 'armor',
  legs: 'armor',
  cape: 'armor',
};

/** Porteur de l'apercu : preset du Heros dans le catalogue de sa source. */
const PREVIEW_HERO = { source: 'western_kingdoms', preset: 'human_hero' };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export class ItemEditor {
  private readonly overlay = el('div', 'workshop item-editor');
  private readonly panel = el('div', 'workshop-panel');
  private readonly view = el('div', 'workshop-view');
  private readonly canvas = el('canvas', 'workshop-canvas');
  private readonly card = el('div', 'item-editor-card');
  private readonly notice = el('div', 'workshop-notice');
  private readonly exportBox = el('textarea', 'workshop-export');
  private readonly stage = new WorkshopStage(this.canvas);
  private readonly clock = new THREE.Clock();
  private frame = 0;
  private catalogues = new Map<string, LoadedCatalogue>();
  private model: WorkshopModel | null = null;
  private heroConfig: WorkshopConfig | null = null;
  private item: EquipmentDef = defaultItem();
  private animated = false;
  private open_ = false;
  /** Section affichee (2026-12-01) : equipement du Heros, ou apparence des projectiles (data/projectileStyles.ts). */
  private mode: 'item' | 'projectiles' = 'item';
  /** Styles en cours d'edition, appliques aussitot au jeu de la page (setProjectileStyles). */
  private styles: ProjectileStyleSet = structuredClone(projectileStyles());
  private styleId: ProjectileStyleId = 'archer';
  /** Apercu des projectiles : projectile agrandi qui tourne, vol en boucle (fleches) ou boules de feu (FireballView). */
  private readonly preview = new THREE.Group();
  private previewStill: THREE.Object3D | null = null;
  private previewFlight: THREE.Object3D | null = null;
  private fireballView: FireballView | null = null;
  private fireballBlasts: { fromX: number; fromZ: number; targetX: number; targetZ: number; elapsed: number; duration: number }[] = [];
  private previewTime = 0;

  constructor(private readonly onClose: () => void) {
    this.overlay.hidden = true;
    this.overlay.append(this.panel, this.view);
    this.view.append(this.canvas, this.card, this.notice);
    document.body.appendChild(this.overlay);
  }

  get isOpen(): boolean {
    return this.open_;
  }

  async open(): Promise<void> {
    this.overlay.hidden = false;
    this.open_ = true;
    this.stage.ensureRenderer();
    this.panel.replaceChildren(el('div', 'workshop-title', "Éditeur d'items"), el('div', 'workshop-hint', 'Chargement des catalogues…'));
    try {
      for (const { id } of SOURCES) this.catalogues.set(id, await loadCatalogue(id));
    } catch (error) {
      this.panel.replaceChildren(el('div', 'workshop-title', "Éditeur d'items"), el('div', 'workshop-hint', `Catalogue indisponible : ${(error as Error).message}`), this.closeButton());
      return;
    }
    if (!this.model) {
      const base = this.catalogues.get(PREVIEW_HERO.source)!;
      this.model = new WorkshopModel(base, this.catalogues);
      this.stage.scene.add(this.model.root);
      const entry = base.catalogue.presets[PREVIEW_HERO.preset];
      this.heroConfig = entry ? configFromEntry(PREVIEW_HERO.preset, entry) : null;
    }
    if (!this.preview.parent) this.stage.scene.add(this.preview);
    this.renderPanel();
    this.refresh();
    this.loop();
  }

  close(): void {
    this.overlay.hidden = true;
    this.open_ = false;
    cancelAnimationFrame(this.frame);
    this.onClose();
  }

  private loop = (): void => {
    if (!this.open_) return;
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.model?.mixer.update(dt);
    if (this.mode === 'projectiles') this.animatePreview(dt);
    this.stage.render();
  };

  // --- Item ---------------------------------------------------------------

  private set(patch: Partial<EquipmentDef>, rebuildPanel = false): void {
    this.item = { ...this.item, ...patch };
    if (rebuildPanel) this.renderPanel();
    this.refresh();
  }

  /** Apercu (Paladin portant l'item), carte et texte exporte. */
  private refresh(): void {
    // Section Projectiles (2026-12-01) : ni Paladin ni carte, l'apercu des projectiles a la place.
    const projectiles = this.mode === 'projectiles';
    if (this.model) this.model.root.visible = !projectiles;
    this.card.hidden = projectiles;
    this.preview.visible = projectiles;
    if (projectiles) {
      this.refreshPreview();
      this.exportBox.value = serializeProjectileStyles(this.styles);
      return;
    }
    const item = this.item;
    // Apercu : le preset du Heros, l'item a la place de l'emplacement vise.
    if (this.model && this.heroConfig) {
      const config: WorkshopConfig = structuredClone(this.heroConfig);
      const slot = EQUIPMENT_SLOTS[item.slot];
      const v = item.visual;
      if (slot.hand && v) config.hands[slot.hand] = { piece: v.piece, source: v.source, scale: v.scale, rotation: [...v.rotation], offset: [...v.offset] };
      if (slot.bodySlot && v) config.body[slot.bodySlot as BodySlot] = { piece: v.piece, source: v.source, scale: v.scale };
      config.allSources = true;
      this.model.apply(config);
      if (!this.animated) this.animated = this.model.play('Infantry_combatIdle') || this.model.play('Infantry_idle');
    }
    // Carte : nom a la couleur de la rarete, cadre, lignes.
    const rarity = RARITIES[item.rarity];
    this.card.style.borderColor = rarity.color;
    const name = el('div', 'item-editor-card-name', item.name || '(sans nom)');
    name.style.color = rarity.color;
    const lines = describeEquipment(item);
    this.card.replaceChildren(
      createSlotIcon(item.slot, rarity.color),
      name,
      el('div', 'item-editor-card-meta', `${rarity.name} · ${EQUIPMENT_TYPES[item.type]} · ${EQUIPMENT_SLOTS[item.slot].label}`),
      ...(item.description ? [el('div', 'item-editor-card-desc', item.description)] : []),
      ...lines.map((l) => el('div', 'item-editor-card-line', l)),
      el('div', 'item-editor-card-meta', `Valeur de vente : ${item.sellValue} or`),
    );
    this.exportBox.value = exportItem(item);
  }

  // --- Panneau ------------------------------------------------------------

  private renderPanel(): void {
    const item = this.item;
    const p = this.panel;
    p.replaceChildren(el('div', 'workshop-title', "Éditeur d'items"));
    // Sections (2026-12-01) : equipement du Heros, ou apparence des projectiles.
    const modes = el('div', 'item-editor-actions');
    const toItem = this.button('Équipement', () => this.setMode('item'));
    const toProjectiles = this.button('Projectiles', () => this.setMode('projectiles'));
    toItem.dataset['action'] = 'section-equipement';
    toProjectiles.dataset['action'] = 'section-projectiles';
    // Section affichee : bouton surligne (classe des ateliers), comme les modes de l'atelier de batiments.
    toItem.classList.toggle('bw-active', this.mode === 'item');
    toProjectiles.classList.toggle('bw-active', this.mode === 'projectiles');
    modes.append(toItem, toProjectiles);
    p.appendChild(modes);
    if (this.mode === 'projectiles') {
      this.renderProjectilePanel();
      return;
    }

    const top = this.section('Item');
    this.row(top, 'Partir de', this.select([{ value: '', label: '— item du catalogue —' }, ...Object.values(EQUIPMENT).map((e) => ({ value: e.id, label: e.name }))], '', (v) => {
      if (v) this.load(structuredClone(EQUIPMENT[v]!));
    }, 'preset'));
    this.row(top, 'Nom', this.text(item.name, (v) => this.set({ name: v, id: item.id === itemIdFromName(item.name) ? itemIdFromName(v) : item.id }), 'name'));
    this.row(top, 'Identifiant', this.text(item.id, (v) => this.set({ id: itemIdFromName(v) }), 'id'));
    const description = el('textarea', 'workshop-text');
    description.rows = 2;
    description.value = item.description;
    description.dataset['name'] = 'description';
    description.addEventListener('input', () => this.set({ description: description.value }));
    this.row(top, 'Description', description);
    const rarity = this.select(RARITY_ORDER.map((r) => ({ value: r, label: RARITIES[r].name })), item.rarity, (v) => this.set({ rarity: v as EquipmentDef['rarity'] }, true), 'rarity');
    rarity.style.color = RARITIES[item.rarity].color;
    this.row(top, 'Rareté', rarity);
    this.row(top, 'Type', this.select(Object.entries(EQUIPMENT_TYPES).map(([value, label]) => ({ value, label })), item.type, (v) => this.set({ type: v as EquipmentDef['type'] }), 'type'));
    this.row(top, 'Emplacement', this.select(EQUIPMENT_SLOT_ORDER.map((s) => ({ value: s, label: EQUIPMENT_SLOTS[s].label })), item.slot, (v) => this.changeSlot(v as EquipmentDef['slot']), 'slot'));
    this.row(top, 'Orientation', this.select(Object.entries(EQUIPMENT_ARCHETYPES).map(([value, label]) => ({ value, label })), item.archetype, (v) => this.set({ archetype: v as EquipmentDef['archetype'] }), 'archetype'));
    this.row(top, 'Portable par', this.select([{ value: '', label: 'Tous les Héros' }, ...HEROES.map((h) => ({ value: h.id, label: h.name }))], item.allowedHeroes?.[0] ?? '', (v) => {
      const { allowedHeroes: _removed, ...rest } = this.item;
      this.item = v ? { ...rest, allowedHeroes: [v] } : rest;
      this.refresh();
    }, 'allowedHeroes'));
    this.row(top, 'Valeur de vente', this.number(item.sellValue, 1, (v) => this.set({ sellValue: Math.max(0, v) }), 'sellValue'));

    const visual = this.section('Visuel');
    const pieces = this.piecesFor(item.visual?.source ?? 'western_kingdoms');
    this.row(visual, 'Source', this.select(SOURCES.map((s) => ({ value: s.id, label: s.label })), item.visual?.source ?? 'western_kingdoms', (v) => {
      const first = this.preferredPiece(v, item.slot);
      this.set({ visual: first ? { source: v, piece: first, scale: item.visual?.scale ?? 1, rotation: item.visual?.rotation ?? [0, 0, 0], offset: item.visual?.offset ?? [0, 0, 0] } : null }, true);
    }, 'source'));
    if (pieces.length === 0) visual.appendChild(el('div', 'workshop-hint', 'Aucune pièce séparée pour cet emplacement dans ce pack : item sans visuel.'));
    this.row(visual, 'Pièce', this.select([{ value: '', label: 'Aucun visuel' }, ...pieces.map((n) => ({ value: n, label: n }))], item.visual?.piece ?? '', (v) => {
      this.set({ visual: v ? { source: item.visual?.source ?? 'western_kingdoms', piece: v, scale: item.visual?.scale ?? 1, rotation: item.visual?.rotation ?? [0, 0, 0], offset: item.visual?.offset ?? [0, 0, 0] } : null }, true);
    }, 'piece'));
    if (item.visual) {
      const v = item.visual;
      this.row(visual, 'Échelle', this.number(v.scale, 0.05, (n) => this.set({ visual: { ...v, scale: Math.max(0.05, n) } }), 'scale'));
      if (EQUIPMENT_SLOTS[item.slot].hand) {
        (['X', 'Y', 'Z'] as const).forEach((axis, i) => {
          this.row(visual, `Rotation ${axis} (°)`, this.number(v.rotation[i]!, 5, (n) => { const r = [...this.item.visual!.rotation] as [number, number, number]; r[i] = n; this.set({ visual: { ...this.item.visual!, rotation: r } }); }, `rot${axis}`));
        });
        (['X', 'Y', 'Z'] as const).forEach((axis, i) => {
          this.row(visual, `Décalage ${axis}`, this.number(v.offset[i]!, 0.01, (n) => { const o = [...this.item.visual!.offset] as [number, number, number]; o[i] = n; this.set({ visual: { ...this.item.visual!, offset: o } }); }, `off${axis}`));
        });
      }
    }

    const stats = this.section('Stats (points affichés)');
    for (const def of EQUIPMENT_STAT_DEFS) {
      this.row(stats, `${def.label}${def.unit ? ` (${def.unit})` : ''}`, this.number(item.stats[def.key] ?? 0, def.step, (n) => this.set({ stats: { ...this.item.stats, [def.key as EquipmentStatKey]: n } }), `stat-${def.key}`));
    }
    const scaling = this.section('Progression par niveau (points par niveau au-delà du 1)');
    for (const def of EQUIPMENT_STAT_DEFS) {
      this.row(scaling, `${def.label}${def.unit ? ` (${def.unit})` : ''}`, this.number(item.scaling[def.key] ?? 0, def.step / 2, (n) => this.set({ scaling: { ...this.item.scaling, [def.key as EquipmentStatKey]: n } }), `scaling-${def.key}`));
    }
    scaling.appendChild(el('div', 'workshop-hint', 'Stats d’un exemplaire de niveau N = stats + progression × (N − 1), sans hasard (récompense de vague : niveau = vague).'));
    const effects = this.section('Effets spéciaux');
    item.effects.forEach((effect, i) => {
      const patch = (change: Partial<TriggeredEffect>, rebuild = false): void => this.set({ effects: this.item.effects.map((e, j) => (j === i ? { ...e, ...change } : e)) }, rebuild);
      this.row(effects, 'Toutes les … attaques', this.number(effect.every, 1, (n) => patch({ every: Math.max(1, Math.floor(n)) }), `effect-${i}-every`));
      this.row(effects, 'Déclenche … fois', this.number(effect.repeat, 1, (n) => patch({ repeat: Math.max(1, Math.floor(n)) }), `effect-${i}-repeat`));
      this.row(effects, 'Effet', this.select(ITEM_EFFECT_ORDER.map((id) => ({ value: id, label: ITEM_EFFECTS[id].label })), effect.effect, (v) => patch({ effect: v as ItemEffectId }, true), `effect-${i}-effect`));
      this.row(effects, ITEM_EFFECTS[effect.effect].amountLabel, this.number(effect.amount, 0.5, (n) => patch({ amount: Math.max(0, n) }), `effect-${i}-amount`));
      effects.appendChild(this.button('Retirer cet effet', () => this.set({ effects: this.item.effects.filter((_, j) => j !== i) }, true)));
    });
    effects.appendChild(this.button('+ Ajouter un effet', () => this.set({ effects: [...this.item.effects, defaultEffect()] }, true)));
    effects.appendChild(el('div', 'workshop-hint', 'Compté sur les attaques de base qui touchent (ni raté, ni esquive, ni Tourbillon, ni sort). Dégâts : valeur + bonus de dégâts magiques du Héros, à chaque déclenchement.'));

    const io = this.section('Export / import');
    const actions = el('div', 'item-editor-actions');
    actions.append(
      this.button('Copier la config', () => {
        this.exportBox.value = exportItem(this.item);
        void navigator.clipboard?.writeText(this.exportBox.value).then(() => this.say('Config copiée.'), () => this.say('Copie impossible : texte sélectionné ci-dessous.'));
        this.exportBox.select();
      }),
      this.button('Exporter JSON', () => {
        const url = URL.createObjectURL(new Blob([exportItem(this.item)], { type: 'application/json' }));
        const a = el('a');
        a.href = url;
        a.download = `${cleanItem(this.item).id}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.say(`Fichier ${a.download} exporté.`);
      }),
      this.button('Charger config', () => {
        try {
          this.load(importItem(this.exportBox.value));
          this.say('Config chargée.');
        } catch (error) {
          this.say(`Config refusée : ${(error as Error).message}`);
        }
      }),
    );
    io.append(actions, el('div', 'workshop-hint', 'Coller une config ci-dessous puis « Charger config ».'), this.exportBox);
    p.appendChild(this.closeButton());
  }

  private load(item: EquipmentDef): void {
    this.item = cleanItem(item);
    this.renderPanel();
    this.refresh();
  }

  /** Changement d'emplacement : type assorti et piece la plus plausible de
   *  la source (bouclier, arme de main droite, objet de main gauche). */
  private changeSlot(slot: EquipmentDef['slot']): void {
    const source = this.item.visual?.source ?? 'western_kingdoms';
    const piece = this.preferredPiece(source, slot);
    this.set({ slot, type: SLOT_TYPES[slot], visual: piece ? { source, piece, scale: 1, rotation: [0, 0, 0], offset: [0, 0, 0] } : null }, true);
  }

  private preferredPiece(source: string, slot: EquipmentDef['slot']): string | undefined {
    const pieces = (this.catalogues.get(source)?.catalogue.pieces ?? []).filter((p) => this.piecesForSlot(source, slot).includes(p.name));
    const shield = (n: string): boolean => /shield/i.test(n);
    const pick =
      slot === 'shield' ? pieces.find((p) => shield(p.name))
      : slot === 'mainHand' ? pieces.find((p) => p.side === 'right')
      : slot === 'offHand' ? pieces.find((p) => p.side === 'left' && !shield(p.name))
      : undefined;
    return (pick ?? pieces[0])?.name;
  }

  private piecesFor(source: string): string[] {
    return this.piecesForSlot(source, this.item.slot);
  }

  /** Pieces d'une source pour un emplacement : objets tenus (mains) ou
   *  pieces de corps de l'emplacement de l'Atelier (tete, epaulieres...). */
  private piecesForSlot(source: string, slot: EquipmentDef['slot']): string[] {
    const def = EQUIPMENT_SLOTS[slot];
    const wanted = def.hand ? 'hand' : def.bodySlot;
    return (this.catalogues.get(source)?.catalogue.pieces ?? []).filter((p) => p.slot === wanted).map((p) => p.name);
  }

  // --- Projectiles (2026-12-01) ----------------------------------------------

  private setMode(mode: 'item' | 'projectiles'): void {
    this.mode = mode;
    if (mode === 'projectiles') this.styles = structuredClone(projectileStyles());
    this.renderPanel();
    this.refresh();
  }

  /** Change le style de la famille affichee, l'applique au jeu de la page, refait l'apercu et le texte exporte. */
  private setStyle(patch: Partial<ArrowStyle> | Partial<FireballStyle>, rebuildPanel = false): void {
    this.styles = { ...this.styles, [this.styleId]: { ...this.styles[this.styleId], ...patch } } as ProjectileStyleSet;
    setProjectileStyles(structuredClone(this.styles));
    if (rebuildPanel) this.renderPanel();
    this.refresh();
  }

  private renderProjectilePanel(): void {
    const who: Record<ProjectileStyleId, string> = {
      archer: 'Archers du joueur et des ennemis (unités à arc). Vol purement visuel.',
      tower: 'Tours (bâtiments défensifs). Vol simulé : seule l’apparence change.',
      ballista: 'Baliste du camp. Vol simulé : seule l’apparence change.',
      fireball: 'Mage et sorts du Héros (boule de feu).',
    };
    const top = this.section('Projectile');
    this.row(top, 'Tireur', this.select(PROJECTILE_STYLE_ORDER.map((id) => ({ value: id, label: PROJECTILE_STYLE_LABELS[id] })), this.styleId, (v) => { this.styleId = v as ProjectileStyleId; this.renderPanel(); this.refresh(); }, 'projectile'));
    top.appendChild(el('div', 'workshop-hint', who[this.styleId]));
    const s = this.styles[this.styleId];
    const lim = (n: number, [lo, hi]: readonly [number, number]): number => Math.min(hi, Math.max(lo, n));
    if (s.forme === 'fleche') {
      const shape = this.section('Forme');
      if (this.styleId === 'ballista') this.row(shape, 'Modèle', this.select([{ value: 'origine', label: 'Modèle d’origine (importé)' }, { value: 'reglable', label: 'Flèche réglable' }], s.modele, (v) => this.setStyle({ modele: v as ArrowStyle['modele'] }, true), 'modele'));
      if (s.modele === 'reglable') {
        this.row(shape, 'Longueur', this.number(s.longueur, 0.05, (n) => this.setStyle({ longueur: lim(n, ARROW_STYLE_LIMITS.longueur) }), 'longueur'));
        this.row(shape, 'Épaisseur du fût', this.number(s.epaisseur, 0.005, (n) => this.setStyle({ epaisseur: lim(n, ARROW_STYLE_LIMITS.epaisseur) }), 'epaisseur'));
        this.row(shape, 'Pointe', this.number(s.pointe, 0.01, (n) => this.setStyle({ pointe: lim(n, ARROW_STYLE_LIMITS.pointe) }), 'pointe'));
        this.row(shape, 'Empennage', this.number(s.empennage, 0.01, (n) => this.setStyle({ empennage: lim(n, ARROW_STYLE_LIMITS.empennage) }), 'empennage'));
      }
      this.row(shape, 'Échelle', this.number(s.echelle, 0.05, (n) => this.setStyle({ echelle: lim(n, ARROW_STYLE_LIMITS.echelle) }), 'echelle'));
      this.row(shape, 'Hauteur de l’arc', this.number(s.arc, 0.05, (n) => this.setStyle({ arc: lim(n, ARROW_STYLE_LIMITS.arc) }), 'arc'));
      const colors = this.section('Couleurs');
      this.row(colors, 'Pointe', this.color(s.pointeCouleur, (v) => this.setStyle({ pointeCouleur: v }), 'pointeCouleur'));
      this.row(colors, 'Fût', this.color(s.futCouleur, (v) => this.setStyle({ futCouleur: v }), 'futCouleur'));
      const fletch = this.color(s.empennageCouleur, (v) => this.setStyle({ empennageCouleur: v }), 'empennageCouleur');
      if (this.styleId !== 'ballista') {
        this.row(colors, 'Empennage du camp', this.checkbox(s.empennageCamp, (v) => this.setStyle({ empennageCamp: v }, true), 'empennageCamp'));
        fletch.disabled = s.empennageCamp;
      }
      this.row(colors, 'Empennage', fletch);
      if (this.styleId !== 'ballista') colors.appendChild(el('div', 'workshop-hint', 'Empennage du camp : bleu clair pour le joueur, rouge pour les ennemis (comme avant).'));
    } else {
      const shape = this.section('Forme');
      this.row(shape, 'Taille', this.number(s.taille, 0.05, (n) => this.setStyle({ taille: lim(n, FIREBALL_STYLE_LIMITS.taille) }), 'taille'));
      this.row(shape, 'Hauteur de l’arc', this.number(s.arc, 0.05, (n) => this.setStyle({ arc: lim(n, FIREBALL_STYLE_LIMITS.arc) }), 'arc'));
      const colors = this.section('Couleurs');
      this.row(colors, 'Cœur', this.color(s.coeur, (v) => this.setStyle({ coeur: v }), 'coeur'));
      this.row(colors, 'Coque', this.color(s.coque, (v) => this.setStyle({ coque: v }), 'coque'));
      this.row(colors, 'Halo', this.color(s.halo, (v) => this.setStyle({ halo: v }), 'halo'));
      this.row(colors, 'Halo extérieur', this.color(s.haloExterieur, (v) => this.setStyle({ haloExterieur: v }), 'haloExterieur'));
      this.row(colors, 'Traînée', this.color(s.traine, (v) => this.setStyle({ traine: v }), 'traine'));
      colors.appendChild(el('div', 'workshop-hint', 'Les flammes qui tournent autour de la boule et l’explosion au sol gardent leurs couleurs.'));
    }
    const reset = this.section('Réglages');
    const resetActions = el('div', 'item-editor-actions');
    resetActions.append(
      this.button('Apparence d’origine', () => { this.styles = { ...this.styles, [this.styleId]: defaultProjectileStyles()[this.styleId] } as ProjectileStyleSet; setProjectileStyles(structuredClone(this.styles)); this.renderPanel(); this.refresh(); this.say(`${PROJECTILE_STYLE_LABELS[this.styleId]} : apparence d’origine.`); }),
      this.button('Tout d’origine', () => { this.styles = defaultProjectileStyles(); setProjectileStyles(structuredClone(this.styles)); this.renderPanel(); this.refresh(); this.say('Tous les projectiles : apparence d’origine.'); }),
    );
    reset.append(resetActions, el('div', 'workshop-hint', 'Apparence seulement : dégâts, portée, cadence et vitesse du vol ne changent pas. Les réglages s’appliquent aussitôt aux projectiles de cette page (partie lancée ensuite depuis le menu) ; pour les garder, exporte projectiles.json.'));
    const io = this.section('Export / import');
    const actions = el('div', 'item-editor-actions');
    actions.append(
      this.button('Copier', () => {
        this.exportBox.value = serializeProjectileStyles(this.styles);
        void navigator.clipboard?.writeText(this.exportBox.value).then(() => this.say('Réglages copiés.'), () => this.say('Copie impossible : texte sélectionné ci-dessous.'));
        this.exportBox.select();
      }),
      this.button('Exporter projectiles.json', () => {
        const url = URL.createObjectURL(new Blob([serializeProjectileStyles(this.styles)], { type: 'application/json' }));
        const a = el('a');
        a.href = url;
        a.download = 'projectiles.json';
        a.click();
        URL.revokeObjectURL(url);
        this.say('Fichier projectiles.json exporté.');
      }),
      this.button('Charger', () => {
        try {
          this.styles = parseProjectileStyles(JSON.parse(this.exportBox.value));
          setProjectileStyles(structuredClone(this.styles));
          this.renderPanel();
          this.refresh();
          this.say('Réglages chargés.');
        } catch (error) {
          this.say(`Réglages refusés : ${(error as Error).message}`);
        }
      }),
    );
    io.append(actions, el('div', 'workshop-hint', 'Coller un projectiles.json ci-dessous puis « Charger ».'), this.exportBox);
    this.panel.appendChild(this.closeButton());
  }

  /** Refait l'apercu du projectile affiche : agrandi au centre (il tourne) et un exemplaire a sa taille en vol. */
  private refreshPreview(): void {
    for (const o of [this.previewStill, this.previewFlight]) if (o) this.preview.remove(o);
    this.previewStill = this.previewFlight = null;
    this.fireballBlasts = [];
    if (this.fireballView) this.fireballView.sync([], 0);
    const s = this.styles[this.styleId];
    if (s.forme === 'boule') {
      if (!this.fireballView) { this.fireballView = new FireballView(); this.preview.add(this.fireballView.group); }
      // Une boule immobile pres du centre (grand temps de vol) et une en vol, en boucle.
      this.fireballBlasts = [
        { fromX: 0, fromZ: -0.6, targetX: 0, targetZ: -0.6, elapsed: 0, duration: 1e9 },
        { fromX: -2.4, fromZ: 0.9, targetX: 2.4, targetZ: 0.9, elapsed: 0, duration: 1.2 },
      ];
      // Le vol suit le relief du jeu (surfaceY) : compense pour rester sur le sol de l'apercu.
      this.fireballView.group.position.y = -(surfaceY(-2.4, 0.9) + surfaceY(2.4, 0.9)) / 2;
      return;
    }
    const make = (): THREE.Object3D => (this.styleId === 'ballista' && s.modele === 'origine' ? buildBallistaBoltPreview() : buildArrowMesh(s, 'player'));
    const still = new THREE.Group();
    still.add(make());
    // Agrandi pour mesurer environ 2,2 cases a l'ecran, quelle que soit sa longueur (carreau d'origine : 0,82 x echelle).
    const length = (this.styleId === 'ballista' && s.modele === 'origine' ? 0.82 : s.longueur) * s.echelle;
    still.scale.setScalar(Math.min(6, 2.2 / Math.max(0.05, length)));
    still.position.set(0, 1.25, -0.4);
    this.previewStill = still;
    this.previewFlight = make();
    this.preview.add(still, this.previewFlight);
  }

  /** Une image de l'apercu : rotation du projectile agrandi, vol en boucle (1,2 s, puis un temps d'arret). */
  private animatePreview(dt: number): void {
    this.previewTime += dt;
    const s = this.styles[this.styleId];
    if (s.forme === 'boule') {
      for (const b of this.fireballBlasts) b.elapsed = b.duration > 100 ? b.elapsed + dt : (b.elapsed + dt) % 1.6;
      const flying = this.fireballBlasts.filter((b) => b.elapsed <= b.duration);
      this.fireballView?.sync(flying as never, dt);
      return;
    }
    if (this.previewStill) this.previewStill.rotation.y += dt * 0.6;
    const flight = this.previewFlight;
    if (!flight) return;
    const t = Math.min(1, (this.previewTime % 1.6) / 1.2);
    const from = -2.4, to = 2.4, base = this.styleId === 'ballista' ? 1.2 : 0.62;
    flight.position.set(from + (to - from) * t, base + Math.sin(t * Math.PI) * s.arc, 0.9);
    flight.rotation.set(0, Math.atan2(-(to - from), 0), 0);
    flight.rotateX(Math.atan((Math.PI * s.arc * Math.cos(t * Math.PI)) / (to - from)));
  }

  // --- Champs ---------------------------------------------------------------

  private section(title: string): HTMLDivElement {
    const s = el('div', 'workshop-section');
    s.appendChild(el('div', 'workshop-section-title', title));
    this.panel.appendChild(s);
    return s;
  }

  private row(parent: HTMLElement, label: string, control: HTMLElement): void {
    const r = el('label', 'workshop-row');
    r.append(el('span', 'workshop-label', label), control);
    parent.appendChild(r);
  }

  private select(options: readonly { value: string; label: string }[], value: string, onChange: (v: string) => void, name: string): HTMLSelectElement {
    const s = el('select', 'workshop-select');
    s.dataset['name'] = name;
    for (const o of options) {
      const option = el('option', undefined, o.label);
      option.value = o.value;
      s.appendChild(option);
    }
    s.value = value;
    s.addEventListener('change', () => onChange(s.value));
    return s;
  }

  private text(value: string, onChange: (v: string) => void, name: string): HTMLInputElement {
    const input = el('input', 'workshop-text');
    input.value = value;
    input.dataset['name'] = name;
    input.addEventListener('change', () => onChange(input.value));
    return input;
  }

  private number(value: number, step: number, onChange: (v: number) => void, name: string): HTMLInputElement {
    const input = el('input', 'workshop-number');
    input.type = 'number';
    input.step = String(step);
    input.value = String(value);
    input.dataset['name'] = name;
    input.addEventListener('input', () => {
      const n = Number(input.value);
      if (Number.isFinite(n)) onChange(n);
    });
    return input;
  }

  /** Couleur `#rrggbb` (2026-12-01, section Projectiles). */
  private color(value: string, onChange: (v: string) => void, name: string): HTMLInputElement {
    const input = el('input', 'workshop-color');
    input.type = 'color';
    input.value = value;
    input.dataset['name'] = name;
    input.addEventListener('input', () => onChange(input.value.toLowerCase()));
    return input;
  }

  /** Case a cocher (2026-12-01, section Projectiles). */
  private checkbox(value: boolean, onChange: (v: boolean) => void, name: string): HTMLInputElement {
    const input = el('input');
    input.type = 'checkbox';
    input.checked = value;
    input.dataset['name'] = name;
    input.addEventListener('change', () => onChange(input.checked));
    return input;
  }

  private button(label: string, onClick: () => void): HTMLButtonElement {
    const b = el('button', 'workshop-button', label);
    b.addEventListener('click', onClick);
    return b;
  }

  private closeButton(): HTMLButtonElement {
    return this.button('Fermer', () => this.close());
  }

  private say(text: string): void {
    this.notice.textContent = text;
  }
}
