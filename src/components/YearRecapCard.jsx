import { useMemo, useState } from 'react'
import { computeYearRecap, recapYear } from '../utils/yearRecap.js'
import YearRecapSheet from './YearRecapSheet.jsx'

// One quiet card on Home in December and January, only for someone with enough settled bets to have a year
// worth showing. Tapping it opens the shareable card.
export default function YearRecapCard({ entries }) {
  const [open, setOpen] = useState(false)
  const recap = useMemo(() => {
    const year = recapYear()
    return year && entries ? computeYearRecap(entries, year) : null
  }, [entries])
  if (!recap) return null
  return (
    <>
      <button type="button" className="year-recap-card" onClick={() => setOpen(true)}>
        <span className="year-recap-card-year">{recap.year}</span>
        <span className="year-recap-card-text">
          <strong>Your year in bets</strong>
          <span>See it and share it with your mates</span>
        </span>
        <span aria-hidden="true">→</span>
      </button>
      {open && <YearRecapSheet recap={recap} onClose={() => setOpen(false)} />}
    </>
  )
}
