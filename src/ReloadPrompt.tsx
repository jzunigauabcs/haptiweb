import { useRegisterSW } from 'virtual:pwa-register/react'
import './ReloadPrompt.css'

function ReloadPrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.error('SW registration error', error)
    },
  })

  const close = () => {
    setOfflineReady(false)
    setNeedRefresh(false)
  }

  if (!offlineReady && !needRefresh) return null

  return (
    <div className="ReloadPrompt-container">
      <div className="ReloadPrompt-toast">
        <div className="ReloadPrompt-message">
          {offlineReady ? (
            <span>App ready to work offline</span>
          ) : (
            <span>New content available, click reload to update.</span>
          )}
        </div>
        {needRefresh && (
          <button
            className="ReloadPrompt-toast-button"
            onClick={() => updateServiceWorker(true)}
          >
            Reload
          </button>
        )}
        <button className="ReloadPrompt-toast-button" onClick={close}>
          Close
        </button>
      </div>
    </div>
  )
}

export default ReloadPrompt
