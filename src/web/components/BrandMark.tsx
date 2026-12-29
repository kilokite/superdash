import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const WORDMARK_SUBPATHS: readonly string[] = [
  "M13.5557 1.70215C13.5557 2.08496 13.4189 2.40625 13.1455 2.66602C12.8857 2.93945 12.5645 3.07617 12.1816 3.07617H3.97852C3.71875 3.08984 3.5 3.15137 3.32227 3.26074C3.1582 3.35645 3.03516 3.47266 2.95312 3.60938C2.87109 3.73242 2.83008 3.8623 2.83008 3.99902C2.83008 4.13574 2.87109 4.27246 2.95312 4.40918C3.03516 4.53223 3.1582 4.64844 3.32227 4.75781C3.5 4.85352 3.71875 4.9082 3.97852 4.92188H9.80273C10.7598 4.94922 11.5459 5.1748 12.1611 5.59863C12.79 6.00879 13.2344 6.4873 13.4941 7.03418C13.7676 7.56738 13.9043 8.11426 13.9043 8.6748C13.9043 9.22168 13.7676 9.76855 13.4941 10.3154C13.2207 10.8486 12.7764 11.3271 12.1611 11.751C11.5459 12.1611 10.7598 12.3662 9.80273 12.3662H9.67969C9.59766 12.3799 9.51562 12.3867 9.43359 12.3867H1.68164C1.29883 12.3867 0.970703 12.2568 0.697266 11.9971C0.4375 11.7236 0.307617 11.3955 0.307617 11.0127C0.307617 10.6299 0.444336 10.3086 0.717773 10.0488C0.977539 9.77539 1.29883 9.63867 1.68164 9.63867H9.92578C10.1855 9.65234 10.3975 9.60449 10.5615 9.49512C10.7393 9.38574 10.8691 9.2627 10.9512 9.12598C11.0332 8.97559 11.0742 8.8252 11.0742 8.6748C11.0742 8.5791 11.0332 8.44922 10.9512 8.28516C10.8691 8.10742 10.7393 7.96387 10.5615 7.85449C10.3975 7.74512 10.1855 7.68359 9.92578 7.66992H4.10156C3.14453 7.64258 2.35156 7.42383 1.72266 7.01367C1.10742 6.60352 0.663086 6.13867 0.389648 5.61914C0.129883 5.08594 0 4.5459 0 3.99902C0 3.46582 0.136719 2.93945 0.410156 2.41992C0.683594 1.88672 1.12793 1.41504 1.74316 1.00488C2.3584 0.594727 3.14453 0.375977 4.10156 0.348633H4.22461C4.30664 0.334961 4.38867 0.328125 4.4707 0.328125H12.1816C12.5645 0.328125 12.8857 0.464844 13.1455 0.738281C13.4189 0.998047 13.5557 1.31934 13.5557 1.70215Z",
  "M22.3432 12.7764C21.6322 12.7764 20.9281 12.6943 20.2309 12.5303C19.5473 12.3662 18.891 12.127 18.2621 11.8125C17.6332 11.4844 17.0795 11.0537 16.601 10.5205C16.1225 9.9873 15.8627 9.35156 15.8217 8.61328V7.75195V4.24512C15.8217 3.8623 15.9584 3.54785 16.2318 3.30176C16.5189 3.04199 16.8539 2.91211 17.2367 2.91211C18.057 2.98047 18.5014 3.4248 18.5697 4.24512V5.14746V7.97754C18.5971 8.40137 18.7543 8.75684 19.0414 9.04395C19.3422 9.31738 19.6703 9.53613 20.0258 9.7002C20.3949 9.86426 20.7709 9.9873 21.1537 10.0693C21.5502 10.1514 21.9467 10.1924 22.3432 10.1924C22.7396 10.1924 23.1293 10.1514 23.5121 10.0693C23.9086 9.9873 24.2846 9.86426 24.64 9.7002C25.0092 9.53613 25.3373 9.31738 25.6244 9.04395C25.9252 8.75684 26.0893 8.40137 26.1166 7.97754V5.14746V4.24512C26.1166 3.8623 26.2533 3.54785 26.5268 3.30176C26.8139 3.04199 27.1488 2.91211 27.5316 2.91211C28.352 2.98047 28.8031 3.4248 28.8852 4.24512V7.75195V8.61328C28.8441 9.35156 28.5775 9.9873 28.0854 10.5205C27.6068 11.0537 27.0531 11.4844 26.4242 11.8125C25.7953 12.127 25.1322 12.3662 24.435 12.5303C23.7514 12.6943 23.0541 12.7764 22.3432 12.7764Z",
  "M33.8787 14.2119C33.7967 15.0322 33.3455 15.4766 32.5252 15.5449C32.1424 15.5449 31.8074 15.415 31.5203 15.1553C31.2469 14.9092 31.1102 14.5947 31.1102 14.2119V4.4502C31.1238 4.06738 31.2674 3.75293 31.5408 3.50684C31.8143 3.24707 32.1424 3.11719 32.5252 3.11719H41.1385C42.3416 3.1582 43.2508 3.44531 43.866 3.97852C44.4813 4.49805 44.9256 5.09277 45.199 5.7627C45.4725 6.41895 45.6092 7.08887 45.6092 7.77246C45.6092 8.4834 45.4725 9.17383 45.199 9.84375C44.9393 10.5 44.4949 11.0947 43.866 11.6279C43.2508 12.1475 42.4646 12.4141 41.5076 12.4277H36.3396C35.9568 12.4277 35.6355 12.291 35.3758 12.0176C35.1023 11.7578 34.9656 11.4365 34.9656 11.0537C34.9656 10.6709 35.0955 10.3496 35.3553 10.0898C35.6287 9.81641 35.9568 9.67969 36.3396 9.67969H41.5896C41.8494 9.67969 42.075 9.57715 42.2664 9.37207C42.4578 9.15332 42.5945 8.90723 42.6766 8.63379C42.7723 8.34668 42.8201 8.06641 42.8201 7.79297C42.8201 7.50586 42.7723 7.22559 42.6766 6.95215C42.5945 6.66504 42.4578 6.41895 42.2664 6.21387C42.075 5.99512 41.8494 5.87891 41.5896 5.86523H34.4119C34.0564 5.87891 33.8787 6.05664 33.8787 6.39844V14.2119Z",
  "M51.9152 12.4277C50.7121 12.3867 49.8029 12.1064 49.1877 11.5869C48.5725 11.0537 48.1281 10.459 47.8547 9.80273C47.5812 9.13281 47.4445 8.45605 47.4445 7.77246C47.4445 7.06152 47.5744 6.37793 47.8342 5.72168C48.1076 5.05176 48.552 4.45703 49.1672 3.9375C49.7961 3.4043 50.5891 3.13086 51.5461 3.11719H59.3391C59.7219 3.11719 60.0432 3.24707 60.3029 3.50684C60.5764 3.75293 60.7131 4.05371 60.7131 4.40918C60.7131 4.77832 60.5764 5.09277 60.3029 5.35254C60.0432 5.59863 59.7219 5.72168 59.3391 5.72168H51.6691C51.3684 5.72168 51.1018 5.82422 50.8693 6.0293C50.6506 6.23438 50.4865 6.50098 50.3771 6.8291C50.2814 7.15723 50.2336 7.47852 50.2336 7.79297C50.2336 8.13477 50.2814 8.46973 50.3771 8.79785C50.4865 9.12598 50.6506 9.39258 50.8693 9.59766C51.1018 9.78906 51.3684 9.8916 51.6691 9.90527H59.3391C59.7219 9.90527 60.0432 10.0283 60.3029 10.2744C60.5764 10.5205 60.7131 10.8145 60.7131 11.1562C60.7131 11.5117 60.5764 11.8125 60.3029 12.0586C60.0432 12.3047 59.7219 12.4277 59.3391 12.4277H51.9152Z",
  "M60.467 7.73145C60.467 7.99121 60.3508 8.2168 60.1184 8.4082C59.9133 8.58594 59.6535 8.6748 59.3391 8.6748H52.633C52.3186 8.6748 52.052 8.58594 51.8332 8.4082C51.6145 8.2168 51.5051 7.99121 51.5051 7.73145C51.5051 7.48535 51.6145 7.2666 51.8332 7.0752C52.052 6.89746 52.3186 6.80859 52.633 6.80859H59.3391C59.6535 6.80859 59.9201 6.9043 60.1389 7.0957C60.3576 7.27344 60.467 7.48535 60.467 7.73145Z",
  "M63.1021 5.70117C63.3619 5.04492 63.7994 4.45703 64.4146 3.9375C65.0436 3.4043 65.8365 3.13086 66.7936 3.11719H74.5045C74.8873 3.11719 75.2086 3.25391 75.4684 3.52734C75.7418 3.78711 75.8785 4.1084 75.8785 4.49121C75.8785 4.87402 75.7418 5.20215 75.4684 5.47559C75.2086 5.73535 74.8873 5.86523 74.5045 5.86523H66.7115C66.4518 5.86523 66.2262 5.97461 66.0348 6.19336C65.8434 6.39844 65.693 6.64453 65.5836 6.93164C65.4879 7.21875 65.44 7.49219 65.44 7.75195V11.3408C65.358 12.1611 64.9068 12.6055 64.0865 12.6738C63.7037 12.6738 63.3688 12.5508 63.0816 12.3047C62.8082 12.0449 62.6715 11.7236 62.6715 11.3408V7.77246H62.692C62.692 7.06152 62.8287 6.37109 63.1021 5.70117Z",
  "M86.4092 0.328125C87.3662 0.382812 88.1523 0.751953 88.7676 1.43555C89.3828 2.10547 89.8271 2.87109 90.1006 3.73242C90.374 4.59375 90.5107 5.47559 90.5107 6.37793C90.5107 7.28027 90.374 8.16211 90.1006 9.02344C89.8408 9.88477 89.3965 10.6572 88.7676 11.3408C88.1523 12.0107 87.3662 12.373 86.4092 12.4277H78.8623C78.4932 12.4141 78.1787 12.2842 77.9189 12.0381C77.6729 11.7783 77.543 11.4639 77.5293 11.0947V6.00879C77.543 5.62598 77.6865 5.31152 77.96 5.06543C78.2334 4.80566 78.5615 4.67578 78.9443 4.67578C79.3135 4.68945 79.6279 4.82617 79.8877 5.08594C80.1475 5.33203 80.2842 5.63965 80.2979 6.00879V9.12598C80.2979 9.49512 80.4893 9.67969 80.8721 9.67969H85.7119C86.2314 9.65234 86.6621 9.4541 87.0039 9.08496C87.3457 8.71582 87.5918 8.29883 87.7422 7.83398C87.9062 7.35547 87.9883 6.87012 87.9883 6.37793C87.9883 5.88574 87.9062 5.40723 87.7422 4.94238C87.5918 4.46387 87.3457 4.04004 87.0039 3.6709C86.6621 3.30176 86.2314 3.10352 85.7119 3.07617H78.8623C78.042 3.00781 77.5977 2.56348 77.5293 1.74316C77.5293 1.36035 77.6523 1.03223 77.8984 0.758789C78.1582 0.485352 78.4795 0.341797 78.8623 0.328125H86.4092Z",
  "M103.81 11.3408V6.39844C103.81 6.05664 103.632 5.87891 103.277 5.86523H96.099C95.8393 5.87891 95.6137 5.99512 95.4223 6.21387C95.2309 6.41895 95.0873 6.66504 94.9916 6.95215C94.9096 7.22559 94.8686 7.50586 94.8686 7.79297C94.8686 8.06641 94.9096 8.34668 94.9916 8.63379C95.0873 8.90723 95.2309 9.15332 95.4223 9.37207C95.6137 9.57715 95.8393 9.67969 96.099 9.67969H101.349C101.732 9.67969 102.053 9.81641 102.313 10.0898C102.586 10.3496 102.723 10.6709 102.723 11.0537C102.723 11.4365 102.586 11.7578 102.313 12.0176C102.053 12.291 101.732 12.4277 101.349 12.4277H96.1811C95.224 12.4141 94.4311 12.1475 93.8021 11.6279C93.1869 11.0947 92.7426 10.5 92.4691 9.84375C92.2094 9.17383 92.0795 8.4834 92.0795 7.77246C92.0795 7.08887 92.2162 6.41895 92.4896 5.7627C92.7631 5.09277 93.2074 4.49805 93.8227 3.97852C94.4379 3.44531 95.3471 3.1582 96.5502 3.11719H105.163C105.546 3.11719 105.874 3.24707 106.148 3.50684C106.421 3.75293 106.565 4.06738 106.579 4.4502V11.3408C106.579 11.7236 106.435 12.0449 106.148 12.3047C105.874 12.5508 105.546 12.6738 105.163 12.6738C104.343 12.6055 103.892 12.1611 103.81 11.3408Z",
  "M121.846 4.30664C121.846 4.64844 121.71 4.93555 121.436 5.16797C121.177 5.38672 120.855 5.49609 120.472 5.49609H111.798C111.62 5.49609 111.476 5.53027 111.367 5.59863C111.258 5.66699 111.176 5.74219 111.121 5.82422C111.066 5.89258 111.039 5.9541 111.039 6.00879C111.039 6.07715 111.066 6.15234 111.121 6.23438C111.176 6.30273 111.258 6.37109 111.367 6.43945C111.476 6.49414 111.62 6.52832 111.798 6.54199H118.504C119.365 6.55566 120.076 6.72656 120.637 7.05469C121.197 7.36914 121.594 7.74512 121.826 8.18262C122.072 8.60645 122.195 9.03711 122.195 9.47461C122.195 9.89844 122.072 10.3291 121.826 10.7666C121.58 11.1904 121.177 11.5664 120.616 11.8945C120.069 12.209 119.365 12.3662 118.504 12.3662C118.353 12.3799 118.244 12.3867 118.176 12.3867H110.219C109.836 12.3867 109.508 12.2773 109.234 12.0586C108.974 11.8262 108.845 11.5459 108.845 11.2178C108.845 10.876 108.981 10.5889 109.255 10.3564C109.514 10.1377 109.836 10.0283 110.219 10.0283H118.668C118.873 10.042 119.037 10.0146 119.16 9.94629C119.297 9.87793 119.399 9.80273 119.468 9.7207C119.536 9.63867 119.57 9.55664 119.57 9.47461C119.57 9.43359 119.536 9.36523 119.468 9.26953C119.399 9.16016 119.297 9.07812 119.16 9.02344C119.037 8.95508 118.873 8.91406 118.668 8.90039H111.941C111.148 8.88672 110.492 8.72266 109.972 8.4082C109.453 8.08008 109.084 7.7041 108.865 7.28027C108.646 6.85645 108.537 6.43262 108.537 6.00879C108.537 5.58496 108.646 5.16797 108.865 4.75781C109.097 4.33398 109.467 3.97168 109.972 3.6709C110.492 3.35645 111.148 3.18555 111.941 3.1582C112.078 3.14453 112.18 3.1377 112.249 3.1377H120.472C120.855 3.1377 121.177 3.25391 121.436 3.48633C121.71 3.70508 121.846 3.97852 121.846 4.30664Z",
  "M125.487 0C125.856 0.0136719 126.17 0.150391 126.43 0.410156C126.69 0.65625 126.826 0.963867 126.84 1.33301V3.11719H133.197C134.154 3.13086 134.941 3.4043 135.556 3.9375C136.185 4.45703 136.629 5.04492 136.889 5.70117C137.162 6.37109 137.299 7.06152 137.299 7.77246H137.32V11.3408C137.32 11.7236 137.176 12.0449 136.889 12.3047C136.615 12.5508 136.287 12.6738 135.904 12.6738C135.084 12.6055 134.633 12.1611 134.551 11.3408V7.75195C134.551 7.49219 134.496 7.21875 134.387 6.93164C134.291 6.64453 134.148 6.39844 133.956 6.19336C133.765 5.97461 133.539 5.86523 133.279 5.86523H126.84V11.3818C126.758 12.2021 126.307 12.6465 125.487 12.7148C125.104 12.7148 124.769 12.5918 124.482 12.3457C124.208 12.0859 124.071 11.7646 124.071 11.3818V1.33301C124.085 0.950195 124.229 0.635742 124.502 0.389648C124.776 0.129883 125.104 0 125.487 0Z"
];
const WORDMARK_FULL_PATH = WORDMARK_SUBPATHS.join('');

const WIREFRAME_TIMINGS: ReadonlyArray<{ begin: number; dur: number; stroke: string }> = [
  { begin: 0.12, dur: 0.40, stroke: '#111114' }, // S
  { begin: 0.155, dur: 0.38, stroke: '#111114' }, // u
  { begin: 0.19, dur: 0.40, stroke: '#111114' }, // p
  { begin: 0.225, dur: 0.38, stroke: '#111114' }, // e shell
  { begin: 0.295, dur: 0.28, stroke: '#FF6AFD' }, // e inner dash
  { begin: 0.26, dur: 0.36, stroke: '#111114' }, // r
  { begin: 0.32, dur: 0.42, stroke: '#FF6AFD' }, // D
  { begin: 0.36, dur: 0.40, stroke: '#FF6AFD' }, // a
  { begin: 0.40, dur: 0.42, stroke: '#FF6AFD' }, // s
  { begin: 0.44, dur: 0.40, stroke: '#FF6AFD' }, // h
];

const SHELL_PATH =
  'M12.5 4H7C5.34 4 4 5.34 4 7V17C4 18.66 5.34 20 7 20H17C18.66 20 20 18.66 20 17V11.5';

function t(sec: number, speed: number): string {
  return `${Number((sec * speed).toFixed(3))}s`;
}

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * SuperDash Brand Mark — matches Figma node 34:414 (Style=OpenShell, #FF6AFD floating corner node)
 */
export function BrandMark({ size = 24, className }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="geometricPrecision"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <path d={SHELL_PATH} stroke="#111114" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="8.5" y="13.5" width="7" height="2.6" rx="1.3" fill="#111114" />
      <rect x="14.5" y="3.2" width="6.3" height="6.3" rx="2" fill="#FF6AFD" />
    </svg>
  );
}

/**
 * Outlined Nico Moji "SuperDash" wordmark exported directly from Figma node 22:52.
 */
export function BrandWordmark({
  height = 16,
  className,
}: {
  height?: number;
  className?: string;
}) {
  const width = Math.round((height / 16) * 138);
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 138 16"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="geometricPrecision"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <path d={WORDMARK_FULL_PATH} fill="#111114" />
    </svg>
  );
}

interface BrandLockupProps {
  markSize?: number;
  wordmarkHeight?: number;
  textClassName?: string;
  className?: string;
  svgClassName?: string;
  playOnMount?: boolean;
  playOnHover?: boolean;
  ambient?: boolean;
  fast?: boolean;
}

/**
 * Unified SuperDash Logo (OpenShell Mark + Nico Moji Wordmark in ONE crisp SVG).
 * Uses pure native SVG SMIL attribute animation (stroke-dashoffset, mask x, rect x/y/width/height)
 * so every single frame stays 100% native-DPI vector sharp with zero CSS transform bitmap blur.
 */
export function BrandLockup({
  markSize = 24,
  className,
  svgClassName,
  playOnMount = false,
  playOnHover = false,
  ambient = false,
  fast = false,
}: BrandLockupProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `sd-ink-grad-${uid}`;
  const maskId = `sd-ink-mask-${uid}`;

  const [reducedMotion, setReducedMotion] = useState(false);
  const [playKey, setPlayKey] = useState(0);
  const [playing, setPlaying] = useState(playOnMount);
  const playingRef = useRef(playOnMount);
  const timerRef = useRef<number | null>(null);
  const animSvgRef = useRef<SVGSVGElement | null>(null);

  const speed = fast ? 0.82 : 1;
  const durationMs = Math.round(1250 * speed);

  useLayoutEffect(() => {
    if (playing && !reducedMotion && animSvgRef.current) {
      try {
        animSvgRef.current.setCurrentTime(0);
      } catch {
        // ignore if unsupported
      }
    }
  }, [playing, playKey, reducedMotion]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) {
      setReducedMotion(true);
      setPlaying(false);
      playingRef.current = false;
    }
  }, []);

  const scheduleStop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      playingRef.current = false;
      setPlaying(false);
      timerRef.current = null;
    }, durationMs);
  }, [durationMs]);

  useEffect(() => {
    if (playOnMount && !ambient && !reducedMotion) {
      scheduleStop();
    }
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [playOnMount, ambient, reducedMotion, scheduleStop]);

  const triggerPlay = useCallback(() => {
    if (!playOnHover || reducedMotion || playingRef.current) return;
    playingRef.current = true;
    setPlayKey((k) => k + 1);
    setPlaying(true);
    scheduleStop();
  }, [playOnHover, reducedMotion, scheduleStop]);

  const width = Math.round((markSize / 24) * 172);
  const isAnimated = playing && !reducedMotion;

  return (
    <span
      onMouseEnter={playOnHover ? triggerPlay : undefined}
      className={cn('inline-flex items-center', className)}
    >
      {isAnimated ? (
        <svg
          ref={animSvgRef}
          key={playKey}
          width={svgClassName ? undefined : width}
          height={svgClassName ? undefined : markSize}
          viewBox="0 0 172 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          shapeRendering="geometricPrecision"
          className={cn('sd-brand-svg shrink-0', svgClassName)}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="84%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
            <mask id={maskId} maskUnits="userSpaceOnUse" x="-10" y="-6" width="160" height="28">
              <rect x="-195" y="-6" width="195" height="28" fill={`url(#${gradId})`}>
                <animate
                  attributeName="x"
                  values="-195; 0"
                  keyTimes="0; 1"
                  calcMode="spline"
                  keySplines="0.22 1 0.36 1"
                  begin={t(0.24, speed)}
                  dur={t(0.72, speed)}
                  fill="freeze"
                />
              </rect>
            </mask>
          </defs>

          {/* Full-area transparent hit rect */}
          <rect x="0" y="0" width="172" height="24" fill="transparent" />

          {/* 1. OpenShell Architectural Trace + Electric #FF6AFD Leading Laser Filament */}
          <path
            d={SHELL_PATH}
            pathLength={100}
            stroke="#111114"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="102"
            strokeDashoffset="102"
          >
            <animate
              attributeName="stroke-dashoffset"
              values="102; 0"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin="0s"
              dur={t(0.5, speed)}
              fill="freeze"
            />
          </path>
          <path
            d={SHELL_PATH}
            pathLength={100}
            stroke="#FF6AFD"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray="15 120"
            strokeDashoffset="15"
            strokeOpacity="0"
          >
            <animate
              attributeName="stroke-dashoffset"
              values="15; -102"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin="0s"
              dur={t(0.5, speed)}
              fill="freeze"
            />
            <animate
              attributeName="stroke-opacity"
              values="0; 0.95; 0.85; 0"
              keyTimes="0; 0.12; 0.72; 1"
              begin="0s"
              dur={t(0.5, speed)}
              fill="freeze"
            />
          </path>

          {/* 2. Bottom Prompt Dash: Crisp Vector Width Extrusion */}
          <rect x="8.5" y="13.5" width="0" height="2.6" rx="1.3" fill="#111114" fillOpacity="0">
            <animate
              attributeName="width"
              values="0; 7.45; 7"
              keyTimes="0; 0.72; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1; 0.33 0 0.67 1"
              begin={t(0.16, speed)}
              dur={t(0.34, speed)}
              fill="freeze"
            />
            <animate
              attributeName="fill-opacity"
              values="0; 1"
              keyTimes="0; 1"
              begin={t(0.16, speed)}
              dur={t(0.08, speed)}
              fill="freeze"
            />
            {ambient && (
              <animate
                attributeName="fill-opacity"
                values="1; 0.36; 1"
                keyTimes="0; 0.5; 1"
                calcMode="spline"
                keySplines="0.45 0 0.55 1; 0.45 0 0.55 1"
                begin="1.32s"
                dur="2.1s"
                repeatCount="indefinite"
              />
            )}
          </rect>

          {/* 3. Restrained Hairline #FF6AFD Echo at Mechanical Detent */}
          <rect
            x="14.5"
            y="3.2"
            width="6.3"
            height="6.3"
            rx="2"
            fill="none"
            stroke="#FF6AFD"
            strokeWidth="0.95"
            strokeOpacity="0"
          >
            <animate
              attributeName="x"
              values="14.5; 12.2"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin={t(0.76, speed)}
              dur={t(0.44, speed)}
              fill="freeze"
            />
            <animate
              attributeName="y"
              values="3.2; 0.9"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin={t(0.76, speed)}
              dur={t(0.44, speed)}
              fill="freeze"
            />
            <animate
              attributeName="width"
              values="6.3; 10.9"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin={t(0.76, speed)}
              dur={t(0.44, speed)}
              fill="freeze"
            />
            <animate
              attributeName="height"
              values="6.3; 10.9"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin={t(0.76, speed)}
              dur={t(0.44, speed)}
              fill="freeze"
            />
            <animate
              attributeName="rx"
              values="2; 3.5"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin={t(0.76, speed)}
              dur={t(0.44, speed)}
              fill="freeze"
            />
            <animate
              attributeName="stroke-width"
              values="1.05; 0.25"
              keyTimes="0; 1"
              begin={t(0.76, speed)}
              dur={t(0.44, speed)}
              fill="freeze"
            />
            <animate
              attributeName="stroke-opacity"
              values="0; 0.55; 0"
              keyTimes="0; 0.22; 1"
              begin={t(0.76, speed)}
              dur={t(0.44, speed)}
              fill="freeze"
            />
          </rect>

          {/* 4. Signature #FF6AFD Corner Node: Concentric Aperture Unfold -> 45deg Mechanical Socket Detent */}
          <rect x="17.55" y="2.65" width="3.8" height="3.8" rx="1.2" fill="#FF6AFD" fillOpacity="0">
            <animate
              attributeName="fill-opacity"
              values="0; 1"
              keyTimes="0; 1"
              begin={t(0.06, speed)}
              dur={t(0.22, speed)}
              fill="freeze"
            />
            <animate
              attributeName="width"
              values="3.8; 6.3"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin={t(0.06, speed)}
              dur={t(0.3, speed)}
              fill="freeze"
            />
            <animate
              attributeName="height"
              values="3.8; 6.3"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin={t(0.06, speed)}
              dur={t(0.3, speed)}
              fill="freeze"
            />
            <animate
              attributeName="rx"
              values="1.2; 2"
              keyTimes="0; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1"
              begin={t(0.06, speed)}
              dur={t(0.3, speed)}
              fill="freeze"
            />
            <animate
              attributeName="x"
              values="17.55; 16.3; 16.3; 14.22; 14.5"
              keyTimes="0; 0.33; 0.54; 0.84; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1; 0.4 0 0.6 1; 0.16 1 0.3 1; 0.33 0 0.67 1"
              begin={t(0.06, speed)}
              dur={t(0.9, speed)}
              fill="freeze"
            />
            <animate
              attributeName="y"
              values="2.65; 1.4; 1.4; 3.48; 3.2"
              keyTimes="0; 0.33; 0.54; 0.84; 1"
              calcMode="spline"
              keySplines="0.16 1 0.3 1; 0.4 0 0.6 1; 0.16 1 0.3 1; 0.33 0 0.67 1"
              begin={t(0.06, speed)}
              dur={t(0.9, speed)}
              fill="freeze"
            />
            {ambient && (
              <>
                <animate
                  attributeName="x"
                  values="14.5; 15.05; 14.5"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines="0.45 0 0.55 1; 0.45 0 0.55 1"
                  begin="1.32s"
                  dur="2.1s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="y"
                  values="3.2; 2.65; 3.2"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines="0.45 0 0.55 1; 0.45 0 0.55 1"
                  begin="1.32s"
                  dur="2.1s"
                  repeatCount="indefinite"
                />
                <animate
                  attributeName="fill-opacity"
                  values="1; 0.72; 1"
                  keyTimes="0; 0.5; 1"
                  calcMode="spline"
                  keySplines="0.45 0 0.55 1; 0.45 0 0.55 1"
                  begin="1.32s"
                  dur="2.1s"
                  repeatCount="indefinite"
                />
              </>
            )}
          </rect>

          {/* 5. Wordmark SuperDash: Precision Wireframe Plotter -> Liquid Ink Fill */}
          <g transform="translate(33, 5)">
            <path d={WORDMARK_FULL_PATH} fill="#111114" mask={`url(#${maskId})`} />
            {WORDMARK_SUBPATHS.map((d, idx) => {
              const spec = WIREFRAME_TIMINGS[idx];
              const fadeDur = spec.dur + 0.14;
              return (
                <path
                  key={idx}
                  d={d}
                  pathLength={100}
                  fill="none"
                  stroke={spec.stroke}
                  strokeWidth="0.82"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="102"
                  strokeDashoffset="102"
                  strokeOpacity="0"
                >
                  <animate
                    attributeName="stroke-dashoffset"
                    values="102; 0"
                    keyTimes="0; 1"
                    calcMode="spline"
                    keySplines="0.22 1 0.36 1"
                    begin={t(spec.begin, speed)}
                    dur={t(spec.dur, speed)}
                    fill="freeze"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values="0; 0.92; 0.85; 0"
                    keyTimes="0; 0.14; 0.64; 1"
                    calcMode="spline"
                    keySplines="0.2 0 0.4 1; 0.4 0 0.6 1; 0.4 0 1 1"
                    begin={t(spec.begin, speed)}
                    dur={t(fadeDur, speed)}
                    fill="freeze"
                  />
                </path>
              );
            })}
          </g>
        </svg>
      ) : (
        <svg
          width={svgClassName ? undefined : width}
          height={svgClassName ? undefined : markSize}
          viewBox="0 0 172 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          shapeRendering="geometricPrecision"
          className={cn('sd-brand-svg shrink-0', svgClassName)}
          aria-hidden="true"
        >
          <rect x="0" y="0" width="172" height="24" fill="transparent" />
          <path d={SHELL_PATH} stroke="#111114" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="8.5" y="13.5" width="7" height="2.6" rx="1.3" fill="#111114" />
          <rect x="14.5" y="3.2" width="6.3" height="6.3" rx="2" fill="#FF6AFD" />
          <g transform="translate(33, 5)">
            <path d={WORDMARK_FULL_PATH} fill="#111114" />
          </g>
        </svg>
      )}
      <span className="sr-only">SuperDash</span>
    </span>
  );
}

/**
 * Full-screen pure white loading splash with centered animated SuperDash logo
 * (used during post-login panel fetch after the initial HTML boot splash is gone).
 */
export function BrandSplash({ fading = false }: { fading?: boolean }) {
  return (
    <div
      role="status"
      aria-label="SuperDash 加载中"
      className={cn('sd-splash-overlay', fading ? 'sd-splash-out' : '')}
    >
      <BrandLockup playOnMount ambient svgClassName="w-[clamp(208px,28vw,272px)] h-auto" />
    </div>
  );
}
