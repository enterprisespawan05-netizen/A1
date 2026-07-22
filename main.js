/**
 * Neve Clone - Main JavaScript
 * Handles interactive menu and responsiveness interactions.
 */

document.addEventListener('DOMContentLoaded', () => {
  // --- DOM Elements ---
  const mobileToggle = document.getElementById('mobile-toggle');
  const navMenu = document.getElementById('nav-menu');
  const navLinks = document.querySelectorAll('.nav-link');
  const themeToggle = document.getElementById('theme-toggle');

  // --- Mobile Menu Toggle ---
  if (mobileToggle && navMenu) {
    mobileToggle.addEventListener('click', () => {
      // Toggle CSS classes on button and menu
      mobileToggle.classList.toggle('active');
      navMenu.classList.toggle('active');
      
      // Prevent background scrolling when menu is active on mobile
      if (navMenu.classList.contains('active')) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = '';
      }
    });
  }

  // --- Close Mobile Menu when clicking a nav link ---
  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      // Set active state styling
      navLinks.forEach(l => l.classList.remove('active'));
      link.classList.add('active');

      // Close mobile menu if open
      if (navMenu && navMenu.classList.contains('active')) {
        mobileToggle.classList.remove('active');
        navMenu.classList.remove('active');
        document.body.style.overflow = '';
      }
    });
  });

  // --- Interactive Micro-effects on Feature Cards ---
  const featureCards = document.querySelectorAll('.feature-card');
  featureCards.forEach(card => {
    card.addEventListener('mouseenter', () => {
      // Add subtle scale or lift transitions handled by CSS classes
    });
    card.addEventListener('mouseleave', () => {
      // Revert state
    });
  });

  // --- Theme Toggle Logic (Day/Night Mode) ---
  if (themeToggle) {
    const updateToggleAccessibility = (theme) => {
      if (theme === 'dark') {
        themeToggle.setAttribute('aria-label', 'Switch to light theme');
      } else {
        themeToggle.setAttribute('aria-label', 'Switch to dark theme');
      }
    };

    // Initialize button accessibility state based on loaded theme
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    updateToggleAccessibility(isDark ? 'dark' : 'light');

    themeToggle.addEventListener('click', () => {
      const isCurrentlyDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const newTheme = isCurrentlyDark ? 'light' : 'dark';
      
      if (newTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
      }
      
      localStorage.setItem('theme', newTheme);
      updateToggleAccessibility(newTheme);
    });
  }
});
