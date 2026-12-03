"use client";

import type { ComponentProps } from "react";
import { motion, type Variants } from "motion/react";

const listVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.045 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", stiffness: 420, damping: 34 },
  },
  exit: { opacity: 0, scale: 0.97, transition: { duration: 0.12 } },
};

// A list whose items fade up one after another on first render, and slide
// into their new place when the list changes.
export function StaggerList(props: ComponentProps<typeof motion.div>) {
  return (
    <motion.div
      variants={listVariants}
      initial="hidden"
      animate="show"
      {...props}
    />
  );
}

export function StaggerItem(props: ComponentProps<typeof motion.div>) {
  return <motion.div layout variants={itemVariants} exit="exit" {...props} />;
}

export function FadeUp({
  delay = 0,
  ...props
}: ComponentProps<typeof motion.div> & { delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 30, delay }}
      {...props}
    />
  );
}
