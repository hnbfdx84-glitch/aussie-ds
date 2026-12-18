import {useUserStore} from "@/stores/user.ts";

const userStore = useUserStore()

export function can(code: string) {
    return userStore.hasAdminPermission(code)
}