import { expect, test, type Page } from '@playwright/test';
import { logInOnDashboard } from './login';

/** A generated test sound: `seconds` of silence as a mono 8 kHz WAV file. */
function silence(seconds: number): Buffer {
  const samples = 8000 * seconds;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples * 2, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(8000, 24);
  header.writeUInt32LE(16000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(samples * 2, 40);
  return Buffer.concat([header, Buffer.alloc(samples * 2)]);
}

const wav = (name: string) => ({
  name,
  mimeType: 'audio/wav',
  buffer: silence(1),
});

async function openNarrator(page: Page): Promise<Page> {
  await logInOnDashboard(page);
  const popup = page.waitForEvent('popup');
  await page.getByRole('link', { name: /^Meeple/ }).click();
  const meeple = await popup;
  await meeple.waitForLoadState();
  await meeple.getByRole('link', { name: /^Narrator/ }).click();
  return meeple;
}

async function createGame(meeple: Page, name: string) {
  await meeple.getByLabel('New game').fill(name);
  await meeple.getByRole('button', { name: 'Add game' }).click();
  await meeple.getByRole('button', { name: new RegExp(name) }).click();
}

test.describe('Narrate a game', () => {
  test('the owner uploads two recordings and they play in order', async ({
    page,
  }) => {
    const name = `Catan ${Date.now()}`;
    const meeple = await openNarrator(page);
    await createGame(meeple, name);

    await meeple
      .getByLabel('Add recordings')
      .setInputFiles([wav('first.wav'), wav('second.wav')]);
    const rows = meeple.getByRole('listitem');
    await expect(rows).toHaveText([/first\s*0:01/, /second\s*0:01/]);

    const play = meeple.getByRole('button', { name: 'Play', exact: true });
    const pause = meeple.getByRole('button', { name: 'Pause', exact: true });
    await play.click();
    await expect(pause).toBeVisible();
    await expect(meeple.getByText('Recording 1 of 2')).toBeVisible();
    await expect(play).toBeVisible();

    await meeple.getByRole('button', { name: /^second/ }).click();
    await expect(meeple.getByText('Recording 2 of 2')).toBeVisible();
    await expect(
      meeple.getByRole('button', { name: /^second/ }),
    ).toHaveAttribute('aria-current', 'true');
    await expect(play).toBeVisible();

    // Each key waits for the drag library's own status message. The library starts listening
    // for arrows a moment after the pick-up, with nothing on the page to show it, so the arrow
    // is pressed until the row is over the other one (with two rows, an extra press is a no-op).
    const status = meeple.getByRole('status');
    const grip = meeple.getByRole('button', { name: 'Move second' });
    await grip.focus();
    await meeple.keyboard.press('Space');
    await expect(grip).toHaveAttribute('aria-pressed', 'true');
    await expect(async () => {
      await meeple.keyboard.press('ArrowUp');
      // Over another row now, not over itself.
      await expect(status).toHaveText(
        /item (\S+) was moved over droppable area (?!\1\.)\S+\./,
        { timeout: 500 },
      );
    }).toPass();
    // The new order shows before the API has it, so wait for the save before reloading.
    const saved = meeple.waitForResponse(
      (r) => r.url().endsWith('/order') && r.request().method() === 'PUT',
    );
    await meeple.keyboard.press('Space');
    await expect(status).toHaveText(/was dropped over droppable area/);
    await expect(rows).toHaveText([/second/, /first/]);
    expect((await saved).ok()).toBe(true);
    await meeple.reload();
    await meeple.getByRole('button', { name: new RegExp(name) }).click();
    await expect(rows).toHaveText([/second/, /first/]);

    meeple.once('dialog', (dialog) => void dialog.accept());
    await meeple.getByRole('button', { name: 'Delete game' }).click();
    await expect(meeple.getByRole('button', { name })).toHaveCount(0);
  });

  test('a file that is not audio shows an error and adds nothing', async ({
    page,
  }) => {
    const name = `Carcassonne ${Date.now()}`;
    const meeple = await openNarrator(page);
    await createGame(meeple, name);

    await meeple.getByLabel('Add recordings').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a sound'),
    });

    await expect(meeple.getByRole('alert')).toContainText(
      'Only audio files are accepted',
    );
    await expect(meeple.getByRole('listitem')).toHaveCount(0);

    meeple.once('dialog', (dialog) => void dialog.accept());
    await meeple.getByRole('button', { name: 'Delete game' }).click();
  });
});
