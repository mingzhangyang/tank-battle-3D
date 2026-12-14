import {test,expect} from '@playwright/test';
test('real WebGL arena, keyboard, pause and reset',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');const canvas=page.locator('#battle');await expect(canvas).toHaveAttribute('data-ready','true');
 await expect.poll(async()=>Number(await canvas.getAttribute('data-tick'))).toBeGreaterThan(2);
 const z=Number(await canvas.getAttribute('data-player-z'));await page.keyboard.down('ArrowUp');
 await expect.poll(async()=>Number(await canvas.getAttribute('data-player-z'))).toBeLessThan(z-.2);await page.keyboard.up('ArrowUp');
 await page.keyboard.down('Space');await expect.poll(async()=>Number(await page.locator('#shots').innerText())).toBeGreaterThan(0);await page.keyboard.up('Space');
 await page.getByRole('button',{name:'Pause',exact:true}).click();await expect(page.locator('#overlay')).toBeVisible();
 const tick=await canvas.getAttribute('data-tick');await page.waitForTimeout(350);expect(await canvas.getAttribute('data-tick')).toBe(tick);
 await page.getByRole('button',{name:'Reset',exact:true}).click();await expect(page.locator('#shots')).toHaveText('000');expect(errors).toEqual([]);
});
test('portrait and landscape controls fit without horizontal overflow',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await expect(page.locator('#battle')).toHaveAttribute('data-ready','true');
 for(const size of [{width:390,height:844},{width:844,height:390},{width:320,height:640}]){
  await page.setViewportSize(size);await expect(page.getByRole('button',{name:'Fire',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});
test('benchmark route exposes fixed quality and normal/stress fixtures',async({page})=>{
 await page.goto('/?benchmark=1&quality=balanced');await expect(page.locator('#lab')).toBeVisible();
 await expect(page.locator('#fixture')).toHaveValue('6');await expect(page.locator('#lab-quality')).toHaveValue('balanced');await expect(page.locator('#save-bench')).toBeDisabled();
});
