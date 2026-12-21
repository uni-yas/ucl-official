import {sendContactMessage} from './ucl-contact.js';

const form = document.getElementById('contact-form');
const root = document.documentElement;
const live = location.origin === 'https://universion-closure-logic.com';
const fields = form.querySelector('fieldset');
const email = form.elements.namedItem('email');
const message = form.elements.namedItem('message');
const name = form.elements.namedItem('name');
const inputs = [email, message, name];
const send = form.querySelector('[type=submit]');
const status = document.getElementById('contact-status');
const again = document.getElementById('contact-again');
const copy = {
  en:{
    label:'Contact form', send:'Send message', check:'Check form', sending:'Sending…',
    example:'We would like to discuss joint research on verification using existing measurement records.',
    emailMissing:'Please enter your email address.', emailInvalid:'Please enter a valid email address.',
    messageMissing:'Please enter a message.', tooLong:'Please shorten this entry.',
    invalid:'Please check the highlighted fields.',
    failed:'We couldn’t confirm your submission. Your message is still here. Please try again later.',
    timeout:'We couldn’t confirm your submission in time. Your message is still here. Please wait before trying again.',
    notReady:'The form is temporarily unavailable. Your message is still here. Please try again later.',
    complete:'Thank you. Your inquiry has been sent.',
    preview:'The form passed validation. Nothing was sent.'
  },
  ja:{
    label:'お問い合わせフォーム', send:'メッセージを送る', check:'入力を確認する', sending:'送信中…',
    example:'例　保存済みの測定記録を用いた検証について、共同研究の可能性を相談したい。',
    emailMissing:'メールアドレスを入力してください。', emailInvalid:'メールアドレスの形式を確認してください。',
    messageMissing:'お問い合わせ内容を入力してください。', tooLong:'文字数を減らしてください。',
    invalid:'入力欄のメッセージをご確認ください。',
    failed:'送信を確認できませんでした。入力内容は残っています。時間をおいて、もう一度お試しください。',
    timeout:'通信に時間がかかり、送信を確認できませんでした。入力内容は残っています。少し待ってから、もう一度お試しください。',
    notReady:'現在フォームを利用できません。入力内容は残っています。時間をおいて、もう一度お試しください。',
    complete:'ありがとうございます。お問い合わせを送信しました。',
    preview:'入力内容を確認しました。プレビューのため送信していません。'
  }
};
const lang = () => root.lang === 'ja' ? 'ja' : 'en';
function errorKey(input){
  if (input.required && !input.value.trim()) return input === email ? 'emailMissing' : 'messageMissing';
  if (input === email && input.validity.typeMismatch) return 'emailInvalid';
  return input.value.length > input.maxLength ? 'tooLong' : '';
}
function validate(input){
  const key = errorKey(input);
  const note = document.getElementById(input.id + '-error');
  input.setAttribute('aria-invalid',String(Boolean(key)));
  note.textContent = copy[lang()][key] || '';
  note.hidden = !key;
  return !key;
}
function update(){
  const words = copy[lang()];
  const pending = form.dataset.state === 'sending';
  form.setAttribute('aria-label', words.label);
  message.placeholder = words.example;
  send.textContent = pending ? words.sending : live ? words.send : words.check;
  send.disabled = pending;
  fields.hidden = form.dataset.state === 'complete';
  again.hidden = !fields.hidden;
  for (const input of inputs){
    input.readOnly = pending;
    if (input.hasAttribute('aria-invalid')) validate(input);
  }
  status.textContent = words[status.dataset.key] || '';
}
function setState(state, key = ''){
  form.dataset.state = state;
  fields.setAttribute('aria-busy',String(state === 'sending'));
  status.dataset.key = key;
  update();
}
for (const input of inputs){
  input.addEventListener('blur', () => { if (input.value) validate(input); });
  input.addEventListener('input', () => {
    if (input.hasAttribute('aria-invalid')) validate(input);
    if (form.dataset.state === 'failed' || form.dataset.state === 'preview') setState('idle');
  });
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (['sending','complete'].includes(form.dataset.state)) return;
  const invalid = inputs.filter(input => !validate(input));
  if (invalid.length || form.elements.namedItem('_honey').value){
    setState('failed', 'invalid');
    (invalid[0] || status).focus();
    return;
  }
  if (!live){
    setState('preview','preview');
    status.focus();
    return;
  }
  const data = Object.fromEntries(new FormData(form));
  data.language = lang();
  setState('sending', 'sending');
  try{
    await sendContactMessage(data);
    form.reset();
    for (const input of inputs) input.removeAttribute('aria-invalid');
    setState('complete', 'complete');
  }catch (err){
    setState('failed', ['invalid','timeout','notReady'].includes(err.code) ? err.code : 'failed');
  }
  status.focus();
});
again.addEventListener('click', () => {
  setState('idle');
  email.focus();
});
document.getElementById('contact-local').hidden = live;
if (live) send.setAttribute('aria-describedby','contact-note');
document.addEventListener('ucl:language',update);
setState('idle');
fields.disabled = false;
