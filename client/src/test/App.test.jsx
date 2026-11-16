import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import store from '../app/store';
import Button from '../components/ui/Button/Button';
import Badge from '../components/ui/Badge/Badge';
import Input from '../components/ui/Input/Input';
import LoginPage from '../pages/public/Auth/LoginPage';
import RegisterPage from '../pages/public/Auth/RegisterPage';
import NotFoundPage from '../pages/public/NotFound/NotFoundPage';
import Footer from '../components/navigation/Footer/Footer';

describe('CrewWeave Frontend Component & Form Tests', () => {
  it('renders Button with variants and handles click events', () => {
    let clicked = false;
    render(
      <Button variant="primary" onClick={() => { clicked = true; }}>
        Click Test
      </Button>
    );

    const btn = screen.getByRole('button', { name: /Click Test/i });
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(clicked).toBe(true);
  });

  it('renders Badge with correct status style', () => {
    render(<Badge variant="in_progress">In Progress</Badge>);
    const badge = screen.getByText('In Progress');
    expect(badge).toBeInTheDocument();
  });

  it('renders Input with label and error state', () => {
    render(<Input label="Task Title" error="Title is required" />);
    expect(screen.getByText('Task Title')).toBeInTheDocument();
    expect(screen.getByText('Title is required')).toBeInTheDocument();
  });

  it('renders LoginPage with form inputs and demo fast fill buttons', () => {
    render(
      <Provider store={store}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByRole('heading', { name: /Welcome back/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Alex/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sarah/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Marcus/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Elena/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /David/i })).toBeInTheDocument();
  });

  it('renders RegisterPage and validates password confirmation', () => {
    render(
      <Provider store={store}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByRole('heading', { name: /Create your account/i })).toBeInTheDocument();
    const nameInput = screen.getByLabelText(/Full Name/i);
    const emailInput = screen.getByLabelText(/Work Email/i);
    const submitBtn = screen.getByRole('button', { name: /Create Account/i });

    fireEvent.change(nameInput, { target: { value: 'New Developer' } });
    fireEvent.change(emailInput, { target: { value: 'dev@crewweave.io' } });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/Password must be at least 6 characters/i)).toBeInTheDocument();
  });

  it('renders NotFoundPage with 404 message and back link', () => {
    render(
      <Provider store={store}>
        <MemoryRouter>
          <NotFoundPage />
        </MemoryRouter>
      </Provider>
    );

    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Page Not Found/i })).toBeInTheDocument();
  });

  it('renders custom portfolio Footer with creator links and tech stack badges', () => {
    render(
      <Provider store={store}>
        <Footer />
      </Provider>
    );

    expect(screen.getByText(/CrewWeave/i)).toBeInTheDocument();
    expect(screen.getByText(/Built & Designed by/i)).toBeInTheDocument();
    expect(screen.getByText('Sangeet')).toBeInTheDocument();

    // Verify tech stack
    expect(screen.getByText('React')).toBeInTheDocument();
    expect(screen.getByText('Node.js')).toBeInTheDocument();
    expect(screen.getByText('Express')).toBeInTheDocument();
    expect(screen.getByText('MongoDB')).toBeInTheDocument();
    expect(screen.getByText('Socket.IO')).toBeInTheDocument();

    // Verify GitHub and LinkedIn portfolio links
    const githubLink = screen.getByRole('link', { name: /Sangeet GitHub Profile/i });
    expect(githubLink).toHaveAttribute('href', 'https://github.com/Sangeet-30');
    expect(githubLink).toHaveAttribute('target', '_blank');

    const linkedinLink = screen.getByRole('link', { name: /Sangeet LinkedIn Profile/i });
    expect(linkedinLink).toHaveAttribute('href', 'https://www.linkedin.com/in/sangeet-a62094255/');
    expect(linkedinLink).toHaveAttribute('target', '_blank');
  });
});
