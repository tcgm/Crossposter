import type { CrossposterApi } from './index'

declare global {
  interface Window {
    api: CrossposterApi
  }
}
