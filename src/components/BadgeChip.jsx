import {
  TargetIcon,
  BookIcon,
  MoneyIcon,
  FlameIcon,
  BadgeCheckIcon,
  TrophyIcon,
  GlobeIcon,
  DiamondIcon,
  HorseIcon,
  HandshakeIcon,
  MegaphoneIcon,
  CrownIcon
} from './icons/Icons.jsx'
import { RARITY_LABEL } from '../utils/achievements.js'

export const BADGE_ICON = {
  target: TargetIcon,
  book: BookIcon,
  money: MoneyIcon,
  flame: FlameIcon,
  perfect: BadgeCheckIcon,
  trophy: TrophyIcon,
  globe: GlobeIcon,
  diamond: DiamondIcon,
  horse: HorseIcon,
  handshake: HandshakeIcon,
  megaphone: MegaphoneIcon,
  crown: CrownIcon
}

// A small earned-badge chip for profiles. The tier (common / uncommon / rare / legendary) is in the title and
// the class, so it reads at a glance without extra words crowding a phone-width row.
export default function BadgeChip({ badge }) {
  const Icon = BADGE_ICON[badge.icon]
  return (
    <span className={`badge-chip rarity-${badge.rarity}`} title={`${badge.label} - ${RARITY_LABEL[badge.rarity]}`}>
      {Icon && <Icon width={14} height={14} />} {badge.label}
    </span>
  )
}
