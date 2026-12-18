import { motion, useReducedMotion } from 'motion/react'

/** Révèle un texte mot par mot à l'entrée dans le viewport. */
export default function RevealText({ text, as = 'h2', className = '', delay = 0, wordClassName = '' }) {
  const reduced = useReducedMotion()
  const Tag = motion[as]
  const words = text.split(' ')

  return (
    <Tag
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.5 }}
      transition={{ staggerChildren: reduced ? 0 : 0.06, delayChildren: delay }}
      aria-label={text}
    >
      {words.map((word, i) => (
        <span key={`${word}-${i}`} className="inline-block overflow-hidden pb-[0.12em] align-top" aria-hidden="true">
          <motion.span
            className={`inline-block ${wordClassName}`}
            variants={{
              hidden: reduced ? { opacity: 0 } : { y: '110%', rotate: 4 },
              show: { y: '0%', rotate: 0, opacity: 1, transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } },
            }}
          >
            {word}
            {i < words.length - 1 ? ' ' : ''}
          </motion.span>
        </span>
      ))}
    </Tag>
  )
}
