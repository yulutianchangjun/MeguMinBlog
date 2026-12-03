import { http, type ApiError } from '@/lib/http'

export interface ApiUser {
  id: number
  username: string
  nickname?: string
  avatar?: string
}

export interface ApiPost {
  id: number
  slug: string
  title: string
  subtitle?: string
  excerpt?: string
  tags?: string[]
  content?: string
  cover?: string
  pinned: boolean
  status: 'published' | 'hidden' | 'draft'
  publishedAt?: string
  views?: number
  /** 服务端点赞总数（按 IP 去重） */
  likes?: number
  categories: string[]
  collections: string[]
  prevSlug?: string
  prevTitle?: string
  nextSlug?: string
  nextTitle?: string
}

export interface ApiCollection {
  id: number
  slug: string
  title: string
  subtitle?: string
  description?: string
  cover?: string
  runes?: string
  sort: number
  postCount: number
}

export interface ApiMessage {
  id: number
  author: string
  content: string
  wall: 'top' | 'left' | 'right'
  bgColor: string
  fontColor: string
  texture: 'none' | 'paper' | 'grid' | 'stars'
  rotation: number
  pinned: boolean
  status?: string
  createdAt: string
}

export interface ApiComment {
  id: number
  postId: number
  author: string
  content: string
  status?: string
  createdAt: string
}

export interface CommentPayload {
  author: string
  content: string
  turnstileToken?: string
}

export interface ApiMusic {
  id: number
  title: string
  artist?: string
  cover?: string
  url: string
  kind: string
  size?: number
  sort?: number
}

export interface ApiCheckin {
  total: number
  streak: number
  checkedToday: boolean
  dates: string[]
}

export interface ApiUvDay {
  date: string
  label: string
  pv: number
  uv: number
}

export interface ApiUv {
  pv: number
  uv: number
  todayPv: number
  todayUv: number
  activeDays: number
  topPages: { path: string; count: number }[]
  series: ApiUvDay[]
}

export interface ApiAnniversary {
  id: number
  label: string
  date: string
  note?: string
  sort: number
  /** 隐藏后不出现在日历与倒计时 */
  visible?: boolean
}

export interface ApiSiteInfo {
  startDate: string
  anniversaries: ApiAnniversary[]
}

export interface AnniversaryPayload {
  label: string
  date: string
  note?: string
  sort?: number
  visible?: boolean
}

export interface ApiFile {
  name: string
  size: number
  url: string
  kind: 'image' | 'audio' | 'other'
  modifiedAt?: string
}

export interface LoginResult {
  token: string
  user: ApiUser
}

export interface PostPayload {
  id?: number
  slug?: string
  title: string
  subtitle?: string
  excerpt?: string
  tags?: string[]
  content: string
  cover?: string
  status?: 'published' | 'hidden' | 'draft'
  pinned?: boolean
  publishedAt?: string
  categories?: string[]
  collections?: string[]
}

export interface CollectionPayload {
  id?: number
  slug?: string
  title: string
  subtitle?: string
  description?: string
  cover?: string
  runes?: string
  sort?: number
}

export interface MessagePayload {
  author: string
  content: string
  wall: string
  bgColor: string
  fontColor: string
  texture: string
  turnstileToken?: string
}

export type { ApiError }

export const authApi = {
  /** 登录验证码：服务端生成算术题，答案只在 Redis 里 */
  captcha: () => http.get<{ question: string }>('/auth/captcha'),
  login: (username: string, password: string, captchaAnswer: string) =>
    http.post<LoginResult>('/auth/login', { username, password, captchaAnswer }),
  logout: () => http.post<void>('/auth/logout'),
  me: () => http.get<ApiUser>('/auth/me'),
}

export const publicApi = {
  posts: (params?: { category?: string; keyword?: string; sort?: string }) =>
    http.get<ApiPost[]>('/posts', params),
  post: (slug: string) => http.get<ApiPost>(`/posts/${encodeURIComponent(slug)}`),
  comments: (slug: string) => http.get<ApiComment[]>(`/posts/${encodeURIComponent(slug)}/comments`),
  createComment: (slug: string, payload: CommentPayload) =>
    http.post<ApiComment>(`/posts/${encodeURIComponent(slug)}/comments`, payload),
  categories: () => http.get<{ name: string; count: number }[]>('/categories'),
  collections: () => http.get<ApiCollection[]>('/collections'),
  collection: (slug: string) =>
    http.get<{ collection: ApiCollection; posts: ApiPost[] }>(`/collections/${encodeURIComponent(slug)}`),
  messages: () => http.get<ApiMessage[]>('/messages'),
  createMessage: (payload: MessagePayload) => http.post<ApiMessage>('/messages', payload),
  music: () => http.get<ApiMusic[]>('/music'),
  site: () => http.get<ApiSiteInfo>('/site'),
  todayStats: () => http.get<{ date: string; pv: number; uv: number }>('/stats/today'),
  checkin: () => http.get<ApiCheckin>('/checkin'),
  track: (path: string, slug?: string) => http.post<void>('/track', { path, slug }),
  /** 当前 IP 是否已赞 + 总赞数 */
  likeStatus: (slug: string) => http.get<{ liked: boolean; total: number }>(`/posts/${encodeURIComponent(slug)}/like`),
  /** 点赞 / 取消点赞 */
  toggleLike: (slug: string) => http.post<{ liked: boolean; total: number }>(`/posts/${encodeURIComponent(slug)}/like`),
}

export const adminApi = {
  posts: () => http.get<ApiPost[]>('/admin/posts'),
  createPost: (payload: PostPayload) => http.post<ApiPost>('/admin/posts', payload),
  updatePost: (id: number, payload: PostPayload) => http.put<ApiPost>(`/admin/posts/${id}`, payload),
  deletePost: (id: number) => http.del<void>(`/admin/posts/${id}`),
  flags: (id: number, params: { pinned?: boolean; status?: string }) =>
    http.patch<ApiPost>(`/admin/posts/${id}/flags`, undefined, params),
  collections: () => http.get<ApiCollection[]>('/admin/collections'),
  createCollection: (payload: CollectionPayload) => http.post<ApiCollection>('/admin/collections', payload),
  updateCollection: (id: number, payload: CollectionPayload) =>
    http.put<ApiCollection>(`/admin/collections/${id}`, payload),
  deleteCollection: (id: number) => http.del<void>(`/admin/collections/${id}`),
  messages: () => http.get<ApiMessage[]>('/admin/messages'),
  pinMessage: (id: number, value: boolean) =>
    http.patch<ApiMessage>(`/admin/messages/${id}/pin`, undefined, { value }),
  messageStatus: (id: number, value: 'approved' | 'hidden') =>
    http.patch<ApiMessage>(`/admin/messages/${id}/status`, undefined, { value }),
  deleteMessage: (id: number) => http.del<void>(`/admin/messages/${id}`),
  deleteComment: (id: number) => http.del<void>(`/admin/comments/${id}`),
  createMusic: (payload: Partial<ApiMusic>) => http.post<ApiMusic>('/admin/music', payload),
  deleteMusic: (id: number) => http.del<void>(`/admin/music/${id}`),
  files: () => http.get<ApiFile[]>('/admin/files'),
  deleteFile: (name: string) => http.del<void>(`/admin/files/${encodeURIComponent(name)}`),
  anniversaries: () => http.get<ApiAnniversary[]>('/admin/anniversaries'),
  createAnniversary: (payload: AnniversaryPayload) =>
    http.post<ApiAnniversary>('/admin/anniversaries', payload),
  updateAnniversary: (id: number, payload: AnniversaryPayload) =>
    http.put<ApiAnniversary>(`/admin/anniversaries/${id}`, payload),
  deleteAnniversary: (id: number) => http.del<void>(`/admin/anniversaries/${id}`),
  setAnniversaryVisible: (id: number, visible: boolean) =>
    http.put<ApiAnniversary>(`/admin/anniversaries/${id}/visible`, { visible }),
  updateStartDate: (startDate: string) =>
    http.put<void>('/admin/site-config', { startDate }),
  uv: () => http.get<ApiUv>('/admin/stats/uv'),
  checkin: () => http.post<ApiCheckin>('/admin/checkin'),
  upload: (file: File) => http.upload<{ url: string }>('/admin/upload', file),
  uploadAudio: (file: File) => http.upload<{ url: string }>('/admin/upload/audio', file),
}
