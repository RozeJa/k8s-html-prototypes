import { describe, expect, it } from 'vitest';
import { apiPost } from '../api/client';
import { deployResults } from './fixtures';
import { captureFormData } from './formData';

function archiveForm() {
  const form = new FormData();
  form.set('subdomain', 'demo-novy');
  form.set('archive', new File(['<h1>demo</h1>'], 'demo.zip', { type: 'application/zip' }));
  return form;
}

function sendXhr(path: string, body: FormData) {
  return new Promise<{ status: number; body: unknown; uploaded: number }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let uploaded = 0;
    xhr.open('POST', path);
    xhr.setRequestHeader('X-Portal-Request', '1');
    xhr.upload.onprogress = (event) => (uploaded = event.loaded);
    xhr.onload = () =>
      resolve({ status: xhr.status, body: JSON.parse(xhr.responseText), uploaded });
    xhr.onerror = () => reject(new Error('XHR selhal'));
    xhr.send(body);
  });
}

describe('captureFormData', () => {
  it('zachytí FormData se souborem odeslanou přes XMLHttpRequest', async () => {
    const capture = captureFormData();

    const response = await sendXhr('/api/prototypes', archiveForm());

    expect(response.status).toBe(200);
    expect(response.body).toEqual(deployResults.newPrototypeOk);
    expect(response.uploaded).toBeGreaterThan(0);
    expect(capture.last()?.get('subdomain')).toBe('demo-novy');
    const archive = capture.last()?.get('archive');
    expect(archive).toBeInstanceOf(File);
    expect((archive as File).name).toBe('demo.zip');
  });

  it('zachytí FormData se souborem odeslanou přes fetch v API klientovi', async () => {
    const capture = captureFormData();

    await expect(apiPost('/api/prototypes/p-demo-klient/versions', archiveForm())).resolves.toEqual(
      deployResults.newVersionOk,
    );

    expect(capture.sent).toHaveLength(1);
    expect((capture.last()?.get('archive') as File).name).toBe('demo.zip');
  });

  it('požadavky bez FormData nezachytí', async () => {
    const capture = captureFormData();

    await apiPost('/api/prototypes/p-demo-klient/current-version', { versionNumber: 1 });

    expect(capture.last()).toBeUndefined();
  });
});
