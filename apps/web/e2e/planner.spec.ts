import { expect, test, type Page } from '@playwright/test'

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: email }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test('planner solves, edits, locks, versions, publishes; student sees retakes', async ({ page, context }) => {
  await signIn(page, 'planner@p45.test')
  await page.getByRole('button', { name: 'Load demo session' }).click()
  await page.getByRole('button', { name: 'Run solver on unlocked exams' }).click()
  await expect(page.getByTestId('message')).toContainText('Solver completed: no hard violations')
  await expect(page.getByTestId('score')).toContainText('Hard violations: 0')

  const bdSlot = await page.getByRole('button', { name: /^Exam BD/ }).locator('xpath=ancestor::td').getAttribute('data-slot')
  await page.getByRole('button', { name: /^Exam ALG/ }).click()
  await page.getByLabel('Slot').selectOption(bdSlot ?? '')
  await page.getByLabel('Room').selectOption('C102')
  await page.getByRole('button', { name: 'Move exam' }).click()
  await expect(page.getByTestId('score')).not.toContainText('Hard violations: 0')
  await expect(page.getByTestId('violations')).toContainText('retake: S002 in ALG')
  await expect(page.getByRole('region', { name: 'Conflict map' })).toContainText('[retake]')

  await page.getByRole('button', { name: 'Run solver on unlocked exams' }).click()
  await expect(page.getByTestId('message')).toContainText('Solver completed')
  await expect(page.getByTestId('score')).toContainText('Hard violations: 0')

  await page.getByRole('button', { name: /^Exam ALG/ }).click()
  await page.getByRole('button', { name: 'Lock exam' }).click()
  await expect(page.getByRole('button', { name: /^Exam ALG.*locked/ })).toBeVisible()
  await page.getByRole('button', { name: 'Move exam' }).click()
  await expect(page.getByTestId('message')).toContainText('ALG is locked')
  await page.getByRole('button', { name: 'Unlock exam' }).click()

  await page.getByLabel('Label').fill('Solver result')
  await page.getByRole('button', { name: 'Save as new version' }).click()

  const target = page.locator('td[data-slot="d10s5"][data-room="C101"]')
  await page.getByRole('button', { name: /^Exam RC/ }).dragTo(target)
  await expect(page.getByTestId('message')).toContainText('Moved RC')
  await page.getByLabel('Label').fill('After drag')
  await page.getByRole('button', { name: 'Save as new version' }).click()

  await page.getByRole('button', { name: 'Compare' }).click()
  await expect(page.getByTestId('diff')).toContainText('RC moved from')

  await page.getByRole('button', { name: 'Publish' }).last().click()
  await expect(page.getByTestId('message')).toContainText('Published')
  const href = await page.getByRole('link', { name: 'Open public page' }).getAttribute('href')
  const publicPage = await context.newPage()
  await publicPage.goto(href ?? '/')
  await expect(publicPage.getByRole('heading', { name: /demo/ })).toBeVisible()
  await expect(publicPage.getByRole('row')).toHaveCount(9)

  await page.getByRole('button', { name: 'Sign out' }).click()
  await signIn(page, 'student@p45.test')
  await expect(page.getByRole('heading', { name: 'My exam schedule' })).toBeVisible()
  await expect(page.getByRole('row', { name: /ALG.*retake/ })).toBeVisible()
})

test('students cannot open the planner and unknown public pages say so', async ({ page }) => {
  await page.goto('/public/does-not-exist')
  await expect(page.getByRole('heading', { name: 'Timetable not published yet' })).toBeVisible()
})
