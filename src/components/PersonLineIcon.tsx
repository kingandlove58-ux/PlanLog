import React from "react";

interface PersonLineIconProps {
  className?: string;
}

export const PersonLineIcon: React.FC<PersonLineIconProps> = ({
  className = "w-5 h-5",
}) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="7.5" r="3.25" />
      <path d="M5.5 19.25C5.5 15.8 8.4 13.5 12 13.5C15.6 13.5 18.5 15.8 18.5 19.25H5.5Z" />
    </svg>
  );
};
