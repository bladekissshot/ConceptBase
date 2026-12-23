// Run against a localhost server initialized with data/seed.json.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: true,
})
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 840 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.status() + ' ' + r.url())
  })
  page.setDefaultTimeout(5000)
  const el = (s) => page.locator(s)
  const button = (s) => page.getByRole('button', { name: s, exact: true })
  const close = async () => {
    await page.keyboard.press('Escape')
    await el('dialog').waitFor({ state: 'detached' })
  }
  const home = async () => {
    await button('概念图鉴').click()
    await el('.card').nth(11).waitFor()
  }
  const find = (t) => el('.cardLink').filter({ hasText: t }).first()
  const tile = (t) => el('.tile').filter({ hasText: t }).first()
  await page.goto(process.env.CONCEPTBASE_URL || 'http://127.0.0.1:3210')
  await el('.card').nth(11).waitFor()
  assert.equal(await el('.card').count(), 12)
  assert.ok((await el('.panorama').boundingBox()).width > 200)
  await page.keyboard.press('Control+k')
  await el('form input:focus').waitFor()
  await page.keyboard.type('Skeleton Loader')
  await el('.resultLine').waitFor()
  assert.equal(await el('.card').count(), 1)
  await page.getByRole('search').getByRole('textbox').fill('灰色占位块')
  await el('.resultLine').filter({ hasText: '灰色' }).waitFor()
  await find('骨架屏').click()
  await button('扫光速度').click()
  await button('暂停').click()
  await button('播放').click()
  await button('复制提示词').click()
  await button('已复制').waitFor()
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    await el('.prompt p').textContent(),
  )
  assert.deepEqual(await el('dialog .chip').allTextContents(), ['界面设计', '加载反馈'])
  await close()
  assert.equal(await el('form input').inputValue(), '灰色占位块')
  await home()
  await button('收藏玻璃拟态').click()
  await button('我的收藏').click()
  await find('玻璃拟态').waitFor()
  await page.reload()
  await button('取消收藏玻璃拟态').click()
  await el('.empty').waitFor()
  await home()
  await button('筛选').click()
  await el('.popover label').filter({ hasText: '视觉设计' }).click()
  await el('.popover label').filter({ hasText: '前端开发' }).click()
  await button('完成').click()
  await el('.paginator').filter({ hasText: '7 个' }).waitFor()
  await button('全部').click()
  await button('列表视图').click()
  await el('.asList').waitFor()
  await button('网格视图').click()
  await button('集合').click()
  await tile('视觉设计').click()
  await find('界面设计').click()
  await find('加载反馈').waitFor()
  await button('全部概念').click()
  await find('进度条').waitFor()
  assert.equal(await el('.card').count(), 5)
  await page.goBack()
  await find('界面设计').waitFor()
  await home()
  await find('粒子系统').scrollIntoViewIfNeeded()
  await find('粒子系统').click()
  await el('dialog .dust').waitFor()
  await close()
  assert.ok(await page.evaluate(() => window.scrollY > 0))
  await find('线框模型').click()
  await el('dialog canvas, dialog .p-wire small').first().waitFor()
  await close()
  await button('下一页').click()
  await find('戏剧性反讽').click()
  await el('.story').waitFor()
  await close()
  await home()
  await page.setViewportSize({ width: 390, height: 844 })
  await find('视差滚动').click()
  await el('dialog input').focus()
  await page.keyboard.press('End')
  assert.equal(await el('output').textContent(), '100')
  await button('重置').click()
  assert.equal(await el('output').textContent(), '50')
  await close()
  await button('深色模式').click()
  await page.waitForSelector('html.dark')
  await button('随机探索').click()
  await el('.detailBody').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log(
    'Browser checks passed: search, examples, copy, favorites, nested collections, filters, 3D, history, responsive layout.',
  )
} finally {
  await browser.close()
}
