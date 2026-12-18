import { createContext, useContext, useState } from 'react'

const QuickAddContext = createContext(null)

// Lets any page open the same global "Log a bet" sheet BottomNav's center
// FAB opens (see App.jsx's Shell) - added for HomePage's Facebook-style
// composer bar, which needs to trigger it from a routed page component
// rather than a nav button passed a callback prop.
export function QuickAddProvider({ children }) {
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  // Which group the sheet should pre-select when opened from a specific place (an empty group's
  // "Log the first slip" -> that group; the Tracker -> private). undefined = no preference, so
  // the sheet falls back to the user's last choice.
  const [preferredGroupId, setPreferredGroupId] = useState(undefined)
  // A screenshot shared in from the OS share sheet; the sheet scans it on open.
  const [initialImage, setInitialImage] = useState(null)
  // ...and/or a bookmaker share link that came in the same way.
  const [initialLink, setInitialLink] = useState(null)
  // Opened from "Scan a slip" in the + menu: the sheet starts with the Import a slip panel already open.
  const [startWithImport, setStartWithImport] = useState(false)
  // Opened from Home's "Resume your unfinished slip": the sheet puts the saved draft straight back.
  const [resumeOnOpen, setResumeOnOpen] = useState(false)
  return (
    <QuickAddContext.Provider
      value={{
        showQuickAdd,
        preferredGroupId,
        initialImage,
        initialLink,
        startWithImport,
        resumeOnOpen,
        openWithShared: ({ file = null, link = null }) => {
          setStartWithImport(false)
          setResumeOnOpen(false)
          setPreferredGroupId(undefined)
          setInitialImage(file)
          setInitialLink(link)
          setShowQuickAdd(true)
        },
        // Takes an optional group id; anything else (e.g. a click event) is ignored.
        openQuickAdd: (groupId, options) => {
          setPreferredGroupId(typeof groupId === 'string' ? groupId : undefined)
          setStartWithImport(Boolean(options && options.scan === true))
          setResumeOnOpen(Boolean(options && options.resume === true))
          setShowQuickAdd(true)
        },
        closeQuickAdd: () => {
          setShowQuickAdd(false)
          setInitialImage(null)
          setInitialLink(null)
          setStartWithImport(false)
          setResumeOnOpen(false)
        }
      }}
    >
      {children}
    </QuickAddContext.Provider>
  )
}

export function useQuickAdd() {
  return useContext(QuickAddContext)
}
