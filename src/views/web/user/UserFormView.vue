<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import InputText from '@/components/ui/AppInputText.vue'
import FloatLabel from '@/components/ui/AppFloatLabel.vue'
import Password from '@/components/ui/AppPassword.vue'
import ToggleSwitch from 'primevue/toggleswitch'
import Button from '@/components/ui/AppButton.vue'
import Message from '@/components/ui/AppMessage.vue'
import { createUserSchema } from '@/schemas/user'
import { queryUserGetOne, updateUser, userCreate } from '@/services/api/user'
import { readApiFailure } from '@/services/api/error'
import { useAuthStore } from '@/stores/auth'
import { useRouter } from 'vue-router'

const props = defineProps<{
  userId?: string | null
}>()

const emit = defineEmits<{
  saved: []
  cancel: []
}>()

const { t, locale } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const editing = computed(() => Boolean(props.userId))
const saving = ref(false)
const loading = ref(false)
const formError = ref('')

const emptyValues = {
  code: '',
  name: '',
  password: '',
  isActive: true,
  isAdmin: false,
}

const { defineField, handleSubmit, errors, setValues, resetForm } = useForm({
  validationSchema: computed(() => {
    void locale.value
    return toTypedSchema(createUserSchema(editing.value ? 'edit' : 'create'))
  }),
  initialValues: { ...emptyValues },
})

const [code, codeAttrs] = defineField('code')
const [name, nameAttrs] = defineField('name')
const [password, passwordAttrs] = defineField('password')
const [isActive, isActiveAttrs] = defineField('isActive')
const [isAdmin, isAdminAttrs] = defineField('isAdmin')

onMounted(async () => {
  formError.value = ''
  resetForm({ values: { ...emptyValues } })
  if (!props.userId) return
  loading.value = true
  try {
    const res = await queryUserGetOne(props.userId)
    if (!res.success || !res.data) {
      await router.replace({ name: 'not-found' })
      return
    }

    setValues({
      code: res.data.code || '',
      name: res.data.name || '',
      password: '',
      isActive: res.data.isActive,
      isAdmin: Boolean(res.data.isAdmin),
    })
  } catch (err) {
    formError.value = readApiFailure(err) || t('user.notFound')
  } finally {
    loading.value = false
  }
})

const submit = handleSubmit(async (values) => {
  formError.value = ''
  const actorId = auth.session?.userId
  if (!actorId) {
    formError.value = t('user.needSession')
    return
  }
  saving.value = true
  try {
    const res = editing.value && props.userId
      ? await updateUser(props.userId, {
        code: values.code,
        name: values.name,
        isActive: values.isActive,
        isAdmin: values.isAdmin,
        updatedBy: actorId,
      })
      : await userCreate({
        code: values.code,
        name: values.name,
        password: values.password || '',
        isActive: values.isActive,
        isAdmin: values.isAdmin,
        createdBy: actorId,
        updatedBy: actorId,
      })
    if (!res.success) {
      formError.value = res.message || t('user.saveError')
      return
    }
    emit('saved')
  } catch (err) {
    formError.value = readApiFailure(err) || t('user.saveError')
  } finally {
    saving.value = false
  }
})
</script>

<template>
  <form class="mt-1.5 grid gap-3" @submit.prevent="submit">
    <div>
      <FloatLabel>
        <InputText id="user-code" name="code" v-model="code" :invalid="Boolean(errors.code)" v-bind="codeAttrs"
          :disabled="loading" class="w-full" />
        <label for="user-code">{{ t('user.code') }}</label>
      </FloatLabel>
      <small class="p-error">{{ errors.code }}</small>
    </div>
    <div>
      <FloatLabel>
        <InputText id="user-name" name="name" v-model="name" :invalid="Boolean(errors.name)" v-bind="nameAttrs"
          :disabled="loading" class="w-full" />
        <label for="user-name">{{ t('user.name') }}</label>
      </FloatLabel>
      <small class="p-error">{{ errors.name }}</small>
    </div>
    <div v-if="!editing">
      <FloatLabel>
        <Password input-id="user-password" v-model="password" :invalid="Boolean(errors.password)" v-bind="passwordAttrs"
          autocomplete="new-password" :disabled="loading" class="w-full" :input-style="{ width: '100%' }" />
        <label for="user-password">{{ t('user.password') }}</label>
      </FloatLabel>
      <small class="p-error">{{ errors.password }}</small>
    </div>
    <div class="flex items-center gap-2.5">
      <ToggleSwitch input-id="user-active" v-model="isActive" :invalid="Boolean(errors.isActive)" v-bind="isActiveAttrs"
        :disabled="loading" />
      <label for="user-active">{{ t('user.active') }}</label>
      <small class="p-error">{{ errors.isActive }}</small>
    </div>
    <div class="flex items-center gap-2.5">
      <ToggleSwitch input-id="user-admin" v-model="isAdmin" :invalid="Boolean(errors.isAdmin)" v-bind="isAdminAttrs"
        :disabled="loading" />
      <label for="user-admin">{{ t('user.admin') }}</label>
      <small class="p-error">{{ errors.isAdmin }}</small>
    </div>
    <Message v-if="formError" severity="error">{{ formError }}</Message>
    <div class="flex flex-wrap justify-end gap-2">
      <Button type="button" :label="t('common.cancel')" :raised="false" text :disabled="saving"
        @click="emit('cancel')" />
      <Button type="submit" :loading="saving" :disabled="loading" :label="t('common.save')" icon="pi pi-save" />
    </div>
  </form>
</template>
