import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
// Self-hosted fonts (OFL): Pretendard for UI text, Black Han Sans for display.
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource/black-han-sans/400.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/controls.css'
// After the shared styles, so a component's own rules win over them.
import App from './App'
import { createQueryClient } from './lib/queryClient'

const queryClient = createQueryClient()

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('#root element not found')

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
