/**
 * Icones des ressources (2026-11-23, demande d'Antoine) : UNE famille pour la ligne economique, les couts des
 * boutons et les fiches. Les dessins sont des SVG en data URI dans ui/style.css (variables `--res-icon-*`,
 * classes `.res-icon--food | wood | stone | gold`) : une image decodee par ressource, partagee par tous les
 * endroits qui l'affichent, aucun element graphique par trait.
 *
 * Les couts restent produits en TEXTE par la logique (run/stockCost.ts, formatCost : « 150 nourriture, 50 or ») ;
 * seul l'affichage change : chaque quantite devient « icone + valeur ». Le mot de la ressource reste dans le
 * document, masque a l'ecran seulement (classe `.res-word`) : textContent et innerText sont inchanges (lecteurs
 * d'ecran, tests), une infobulle (title) garde le texte complet.
 */
export type ResourceIconKind = 'food' | 'wood' | 'stone' | 'gold';

const KIND_OF_WORD: Readonly<Record<string, ResourceIconKind>> = { nourriture: 'food', bois: 'wood', pierre: 'stone', or: 'gold' };

/** « 150 nourriture », « 2,5 or » : quantite puis mot de ressource entier ; la virgule qui separe deux quantites
 *  d'un meme cout est prise avec le mot (masquee, remplacee par un espacement). */
const COST_PATTERN = /(\d+(?:,\d+)?) (nourriture|bois|pierre|or)(?![\p{L}\d])(, (?=\d))?/gu;

/** Element « icone » d'une ressource (ligne economique, couts). */
export function resourceIcon(kind: ResourceIconKind): HTMLElement {
  const icon = document.createElement('i');
  icon.className = `res-icon res-icon--${kind}`;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

/**
 * Ecrit `text` dans `target` (contenu remplace) : chaque quantite de ressource y devient son icone suivie de sa
 * valeur ; le reste du texte est inchange. Sans quantite de ressource : simple texte.
 */
export function setTextWithResourceIcons(target: HTMLElement, text: string): void {
  COST_PATTERN.lastIndex = 0;
  if (!COST_PATTERN.test(text)) {
    target.textContent = text;
    return;
  }
  const nodes: (Node | string)[] = [];
  let last = 0;
  COST_PATTERN.lastIndex = 0;
  for (let match = COST_PATTERN.exec(text); match; match = COST_PATTERN.exec(text)) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const amount = document.createElement('span');
    amount.className = 'res-amount';
    const word = document.createElement('span');
    word.className = 'res-word';
    word.textContent = ` ${match[2]}${match[3] ?? ''}`;
    amount.append(resourceIcon(KIND_OF_WORD[match[2]!]!), match[1]!, word);
    nodes.push(amount);
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  target.replaceChildren(...nodes);
}
