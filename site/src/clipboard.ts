/** Copies text to the clipboard; uses a hidden textarea when the async API is unavailable. Resolves false on failure. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    document.body.removeChild(area);
  }
}

export type InstallCommands = { add: string; install: string };

export const installCommands = (repo: string, marketplace: string, plugin: string): InstallCommands => ({
  // The full HTTPS URL resolves dependency tags without a GitHub SSH key (the owner/repo shorthand looks them up over SSH).
  add: `claude plugin marketplace add https://github.com/${repo}.git --scope project`,
  install: `claude plugin install ${plugin}@${marketplace} --scope project`,
});
