import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';

export const readDay = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('scoopAndSip:activeDay')));
export const readDownload = async (download) => readFile(await download.path(), 'utf8');

export async function addDrink(page, size, addOn) {
  await page.getByRole('button', { name: 'Milk Tea', exact: true }).click();
  await page.getByRole('button', { name: /^Okinawa/ }).click();
  await page.getByRole('button', { name: new RegExp(`^${size}`) }).click();
  if (addOn) await page.getByRole('button', { name: new RegExp(`^\\+ ${addOn}`) }).click();
  await page.getByRole('button', { name: 'Add to order' }).click();
}

export async function addPettyCash(page, amount, reason) {
  await page.goto('/petty-cash');
  await page.getByLabel('Amount').fill(amount);
  await page.getByLabel('Reason').fill(reason);
  await page.getByLabel('Staff name').fill('Ana');
  await page.getByRole('button', { name: 'Add entry' }).click();
  await expect(page.getByRole('cell', { name: reason })).toBeVisible();
}

export async function addOrder(page, qty, unitCost) {
  await page.goto('/purchase-orders');
  await page.getByLabel('Supplier').fill('Ice Co');
  await page.getByLabel('Item').fill('Ice');
  await page.getByLabel('Quantity').fill(qty);
  await page.getByLabel('Unit cost').fill(unitCost);
  await page.getByRole('button', { name: 'Add order' }).click();
  await expect(page.getByRole('cell', { name: 'Ice Co' })).toBeVisible();
}

export async function voidFirst(page, reason) {
  await page.getByRole('button', { name: 'Void', exact: true }).click();
  await page.getByLabel('Void reason').fill(reason);
  await page.getByRole('button', { name: 'Confirm void' }).click();
}
