/** Entry page behaviour: expanding the file, choosing the install folder,
 *  reading the notes in Korean, and copying individual code blocks. */

function initFilePreview() {
  const toggle = document.querySelector<HTMLButtonElement>('#pc-file-toggle');
  const preview = document.getElementById('pc-file-preview');
  if (!toggle || !preview) return;
  // Short files fit the preview; there is nothing to expand.
  if (preview.scrollHeight <= preview.clientHeight + 4) {
    preview.dataset.expanded = '';
    toggle.hidden = true;
    return;
  }
  toggle.addEventListener('click', () => {
    const expanded = preview.toggleAttribute('data-expanded');
    toggle.setAttribute('aria-expanded', String(expanded));
    if (!expanded) document.getElementById('file')?.scrollIntoView({ block: 'start' });
  });
}

function initSaveCommand() {
  const command = document.getElementById('pc-save-command');
  document.querySelectorAll<HTMLInputElement>('input[name="pc-skill-home"]').forEach((input) => {
    const apply = () => {
      if (command && input.checked) command.textContent = input.value;
    };
    input.addEventListener('change', apply);
    // The browser may restore a previous choice when the reader comes back.
    apply();
  });
}

function initCodeBlockCopy() {
  const template = document.querySelector<HTMLTemplateElement>('#pc-code-copy');
  if (!template) return;
  document.querySelectorAll<HTMLElement>('.entry-code pre').forEach((pre, index) => {
    pre.id ||= `pc-code-${index}`;
    const block = document.createElement('div');
    block.className = 'code-block';
    const place = pre.previousElementSibling;
    pre.replaceWith(block);
    const control = template.content.cloneNode(true) as DocumentFragment;
    control.querySelector('button')?.setAttribute('commandfor', pre.id);
    const bar = document.createElement('div');
    bar.className = 'code-bar';
    if (place?.matches('.code-place')) bar.append(place);
    bar.append(control);
    block.append(bar, pre);
  });
}

function initNotesLanguage() {
  document.querySelector('#pc-read-korean')?.addEventListener('click', () => {
    document.getElementById('pc-language-toggle')?.click();
    // The button disappears with the English view, so move focus to what replaced it.
    const notes = document.getElementById('notes-ko');
    notes?.focus({ preventScroll: true });
    notes?.scrollIntoView({ block: 'start' });
  });
}

initFilePreview();
initSaveCommand();
initCodeBlockCopy();
initNotesLanguage();
