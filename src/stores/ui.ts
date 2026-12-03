import { defineStore } from 'pinia'
import { ref } from 'vue'
import { readJSON, writeJSON } from '@/lib/storage'

export type AdminTab = 'posts' | 'collections' | 'site' | 'files' | 'data' | 'stats'

export const useUiStore = defineStore('ui', () => {
  const loginOpen = ref(false)
  const adminOpen = ref(false)
  const adminTab = ref<AdminTab>('posts')
  const mobileNavOpen = ref(false)
  /** 背景火雨开关：默认开启，用户选择持久化在本机 */
  const fireRainEnabled = ref<boolean>(readJSON('fire-rain', true))

  function toggleFireRain() {
    fireRainEnabled.value = !fireRainEnabled.value
    writeJSON('fire-rain', fireRainEnabled.value)
    return fireRainEnabled.value
  }

  function openLogin() {
    if (!loginOpen.value) loginOpen.value = true
  }
  function closeLogin() {
    loginOpen.value = false
  }
  function openAdmin(tab: AdminTab = 'posts') {
    adminTab.value = tab
    adminOpen.value = true
  }
  function closeAdmin() {
    adminOpen.value = false
  }

  return {
    loginOpen,
    adminOpen,
    adminTab,
    mobileNavOpen,
    fireRainEnabled,
    toggleFireRain,
    openLogin,
    closeLogin,
    openAdmin,
    closeAdmin,
  }
})
