import { tokenizeGameText } from '../logic/richText';

export default function RichGameText({ children, as: Tag = 'span', className = '' }) {
  if (typeof children !== 'string' && typeof children !== 'number') {
    return <Tag className={`rich-game-text ${className}`.trim()}>{children}</Tag>;
  }

  return (
    <Tag className={`rich-game-text ${className}`.trim()}>
      {tokenizeGameText(children).map((segment, index) => (
        segment.tone
          ? <span key={`${index}-${segment.text}`} className={`rich-game-text__token rich-game-text__token--${segment.tone}`}>{segment.text}</span>
          : segment.text
      ))}
    </Tag>
  );
}
