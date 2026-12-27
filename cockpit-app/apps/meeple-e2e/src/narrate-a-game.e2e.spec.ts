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
  buffer: silence(0.4),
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
    await expect(meeple.getByRole('listitem')).toHaveText([
      /1\. first/,
      /2\. second/,
    ]);

    await meeple
      .getByRole('switch', { name: 'Play everything in order' })
      .click();
    await meeple.getByLabel(/Pause between recordings/).fill('0');
    await meeple.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(meeple.getByText('Playing: first')).toBeVisible();
    await expect(meeple.getByText('Playing: second')).toBeVisible();
    await expect(meeple.getByText('Paused: second')).toBeVisible();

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
