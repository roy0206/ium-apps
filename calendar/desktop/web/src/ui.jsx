import {Tooltip, Typography} from 'antd';
import {QuestionCircleOutlined} from '@ant-design/icons';

/* ═══ 시안의 작은 부품 — antd 에 짝이 없어 직접 지은 것 ═══════════════════════════════
 *
 *   `Tip`     제목 옆 `?` — 설명은 hover(antd `Tooltip` 을 감싼 것뿐)
 *   `Row`     목록 줄 하나 — [아이콘] 이름 · 옅은 메타 · hover 때 서는 조작 / 아래 줄. antd 6 의 `List` 는 폐기
 *             예정(콘솔 경고: 「`Listy` 를 쓰라」)이고 `Listy` 는 가상 스크롤 상자라 줄의 모양을 주지 않는다 —
 *             지금 화면의 `components/List.jsx` 와 같은 꼴을 손으로 짓는다.
 *   `Head`    절 머리 — 이름 · 수 · `?` · 오른쪽 끝 조작(지금 화면의 `Section` 머리)
 *   `ErrorLine` 오류 한 줄
 */

export function Tip({items}) {
  return (
    <Tooltip classNames={{root: 'p-tip-pop'}} title={<ul className="p-tip-list">{items.map(([b, text], i) => (
      <li key={i}><b>{b}</b> {text}</li>))}</ul>}>
      <QuestionCircleOutlined className="p-tip" aria-label="설명" />
    </Tooltip>
  );
}

export function Head({title, count, tip, actions, level = 3}) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <header className={'p-head l' + level}>
      <H className="p-head-title">{title}{count ? <span className="p-sec-n">{count}</span> : null}{tip}</H>
      {actions ? <span className="p-head-acts">{actions}</span> : null}
    </header>
  );
}

export function Row({icon, name, title, meta, sub, subTitle, actions, tone, onOpen, cls, ...rest}) {
  const open = onOpen ? {role: 'button', tabIndex: 0, onClick: (e) => {
    if (e.target.closest('button, a, input, label') && e.target !== e.currentTarget) return;
    onOpen(e);
  }, onKeyDown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); onOpen(e); } }} : {};
  return (
    <li className={'p-ls-row' + (tone ? ' t-' + tone : '') + (onOpen ? ' is-open' : '') + (cls ? ' ' + cls : '')}
        {...open} {...rest}>
      <div className="p-ls-self">
        {icon ? <span className="p-ls-ico" aria-hidden="true">{icon}</span> : null}
        <span className="p-ls-name" title={title || undefined}>{name}</span>
        {meta ? <span className="p-ls-meta">{meta}</span> : null}
        {actions ? <span className="p-ls-acts">{actions}</span> : null}
      </div>
      {sub ? <div className="p-ls-sub" title={subTitle || undefined}>{sub}</div> : null}
    </li>
  );
}

export const List = ({children, empty}) => {
  const rows = [].concat(children || []).flat().filter(Boolean);
  return rows.length ? <ul className="p-ls">{rows}</ul> : (empty || null);
};

export function ErrorLine({error}) {
  if (!error) return null;
  return <Typography.Text type="danger" className="p-error">{String(error.message || error)}</Typography.Text>;
}

export const EmptyLine = ({children}) => <p className="p-empty-line">{children}</p>;
