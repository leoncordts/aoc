import { useEffect, useState } from 'react';
import { cardArtUrl, prepareArt } from '../logic/cardArt';

// Always keep the play image on screen while the detail version decodes.
export default function CardArt({ card, detail = false, size = 'play', customArt, ...props }) {
  const base = cardArtUrl(card, size, customArt);
  const large = detail && cardArtUrl(card, 'detail', customArt);
  const [decoded, setDecoded] = useState(null);
  useEffect(() => {
    if (!large || large === base) return;
    let active = true;
    prepareArt(large).then(ready => { if (active && ready) setDecoded(large); });
    return () => { active = false; };
  }, [large, base]);
  return base ? <img {...props} decoding="async" src={large && decoded === large ? large : base} /> : null;
}

