export interface UserValidateRequest {
  code: string
  password: string
  loginAt: string
}

export interface ViewMenuPermission {
  id: string
  name?: string | null
  isAllow: boolean
}

export interface ViewPlatformPermission {
  code?: string | null
  menus?: ViewMenuPermission[] | null
}

export interface ViewValidateUser {
  id: string
  keyword?: string | null
  code?: string | null
  name?: string | null
  isAdmin?: boolean
}

export interface UserQueryResultRequest {
  page?: number
  pageSize?: number
  id?: string | null
  ids?: string[] | null
  keyword?: string | null
  isActive?: boolean | null
}

export interface ViewUser {
  id: string
  code?: string | null
  name?: string | null
  avatar?: string | null
  isActive: boolean
  isAdmin?: boolean
  createdAt?: string
  createdBy?: string
  updatedAt?: string
  updatedBy?: string
}

export interface UserQueryResult {
  items?: ViewUser[] | null
  totalCount: number
  page: number
  pageSize: number
  totalPage?: number
  hasNextPage?: boolean
  hasPreviousPage?: boolean
}

export interface UserCreateRequest {
  code: string
  name: string
  password: string
  isActive: boolean
  isAdmin: boolean
  createdBy: string
  updatedBy: string
}

export interface UpdateUserRequest {
  code: string
  name: string
  isActive: boolean
  isAdmin: boolean
  updatedBy: string
}

export interface DeleteUserRequest {
  updatedBy: string
}
