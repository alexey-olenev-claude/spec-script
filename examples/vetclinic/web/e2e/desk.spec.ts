import { expect, test, type Page } from '@playwright/test'

// Регистратор за стойкой: вход, поиск владельца, подтверждение заявки, запись на приём, отмена, оплата счёта.
// Тексты на экране — подписи из модели (zz_labels.ts): «подтверждена», «Подтвердить», «Принять оплату»…
test.describe.configure({ mode: 'serial' })

async function login(page: Page) {
  await page.goto('/')
  await page.getByLabel('Табельный номер').fill('1003')
  await page.getByRole('button', { name: 'Войти' }).click()
  await expect(page.getByText('Смирнова Ольга')).toBeVisible()
  await expect(page.getByText('Центральный · Москва, ул. Лесная, 1')).toBeVisible()
}

test('вход и расписание дня — по врачам', async ({ page }) => {
  await login(page)
  // первый день демо (вечером — завтра): листаем вперёд до дня, где принимают оба врача
  await expect(page.locator('.card h2')).toContainText('Расписание')
  for (let i = 0; i < 3 && (await page.locator('.vet').count()) < 2; i++) {
    await page.getByRole('button', { name: 'следующий день' }).click()
    await page.waitForLoadState('networkidle')
  }
  await expect(page.locator('.vet h3')).toHaveText(['Иванова Анна', 'Петров Олег'])
  await page.screenshot({ path: 'e2e/screens/schedule.png', fullPage: true })
})

test('поиск владельца по словам и карточка', async ({ page }) => {
  await login(page)
  await page.getByRole('link', { name: 'Владельцы' }).click()
  await page.getByPlaceholder('ФИО или телефон').fill('0001 ИВАНОВА')
  await expect(page.locator('.list a')).toHaveCount(1)
  await page.screenshot({ path: 'e2e/screens/owners.png', fullPage: true })
  await page.getByRole('link', { name: /Иванова Мария/ }).click()
  await expect(page.locator('.list .row', { hasText: 'Рекс' })).toBeVisible()
  await expect(page.locator('.list .row', { hasText: 'Мурка' })).toBeVisible()
  await page.screenshot({ path: 'e2e/screens/owner.png', fullPage: true })
})

test('заявку владельца подтверждают, другую запись отменяют с причиной', async ({ page }) => {
  await login(page)
  await page.goto('/#/owners?q=иванова мария')
  await page.getByRole('link', { name: /Иванова Мария/ }).click()
  await page.locator('.list a', { hasText: 'стрижка когтей' }).click()
  await expect(page.locator('h2 .status')).toHaveText('заявка')
  await page.getByRole('button', { name: 'Подтвердить' }).click()
  await expect(page.locator('h2 .status')).toHaveText('подтверждена')
  await page.screenshot({ path: 'e2e/screens/appointment.png', fullPage: true })
  await page.getByRole('button', { name: 'Отменить', exact: true }).click()
  await page.getByPlaceholder('Причина отмены').fill('владелец уезжает')
  await page.getByRole('button', { name: 'Отменить запись' }).click()
  await expect(page.locator('h2 .status')).toHaveText('отменена')
  await expect(page.getByText('владелец уезжает')).toBeVisible()
  await expect(page.getByText('Действий нет')).toBeVisible()
})

test('запись на приём из карточки владельца; время в прошлом — ошибка из модели', async ({ page }) => {
  await login(page)
  await page.goto('/#/owners?q=сидоров')
  await page.getByRole('link', { name: /Сидоров Алексей/ }).click()
  await page.getByRole('link', { name: 'Записать на приём' }).click()
  await page.getByLabel('Врач').selectOption({ label: 'Петров Олег' })
  await page.getByLabel('Причина').fill('прививка')
  // сегодня, но время уже прошло: прошлую дату не даст выбрать браузер, прошедшее время отклоняет сервис (StartsInPast)
  await page.getByLabel('Дата').fill(new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10))
  await page.getByLabel('Время').fill('00:15')
  await page.getByRole('button', { name: 'Записать' }).click()
  await expect(page.locator('.problem')).toHaveText('Время приёма уже прошло — выберите будущее время.')   // описание ошибки из модели
  await page.screenshot({ path: 'e2e/screens/book-error.png', fullPage: true })
  const day = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10)
  await page.getByLabel('Дата').fill(day)
  await page.getByLabel('Время').fill('12:15')
  await page.getByRole('button', { name: 'Записать' }).click()
  await expect(page.locator('h2 .status')).toHaveText('подтверждена')
  await expect(page.getByText('Петров Олег')).toBeVisible()
  await expect(page.getByText('прививка')).toBeVisible()
})

test('оплата счёта частями: остаток, затем полностью', async ({ page }) => {
  await login(page)
  await page.getByRole('link', { name: /Счета к оплате/ }).click()
  const row = page.locator('tbody tr').first()
  await expect(row).toContainText('4 700,00 ₽')
  await expect(page.locator('.badge')).toHaveText('1')
  await page.screenshot({ path: 'e2e/screens/invoices.png', fullPage: true })
  await row.getByRole('button', { name: 'Принять оплату' }).click()
  await page.getByLabel('сумма, ₽').fill('1000')
  await page.locator('tr.sub').getByRole('button', { name: 'Принять оплату' }).click()
  await expect(row).toContainText('частично оплачен')
  await expect(row).toContainText('3 700,00 ₽')
  await row.getByRole('button', { name: 'Принять оплату' }).click()
  await page.locator('tr.sub').getByRole('button', { name: 'Принять оплату' }).click()
  await expect(page.getByText('Неоплаченных счетов нет.')).toBeVisible()
})
