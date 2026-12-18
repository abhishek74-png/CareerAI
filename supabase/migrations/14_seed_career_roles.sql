-- =========================================================================
-- Migration 14: Seed Canonical Career Roles Master Catalog
-- Populates public.career_roles with genuine engineering & data tracks so
-- Career Match queries real Supabase tracks cleanly.
-- Safe, transactional, idempotent. Do NOT execute without approval.
-- =========================================================================

BEGIN;

INSERT INTO public.career_roles (
  title,
  category,
  description,
  avg_salary,
  growth_rate,
  required_skills,
  recommended_projects
)
VALUES
  (
    'Full Stack Developer',
    'Full Stack',
    'Design, build, and deploy end-to-end web applications spanning responsive UI components, REST/GraphQL APIs, relational/NoSQL databases, and cloud deployments.',
    '$75,000 - $130,000',
    '+22% YoY',
    ARRAY['JavaScript', 'TypeScript', 'React', 'Node.js', 'Express', 'PostgreSQL', 'MongoDB', 'REST API', 'Git', 'Docker'],
    ARRAY[
      'Multi-tenant SaaS Task & Analytics Platform with Auth, Role Permissions & Stripe',
      'Real-time Collaborative API Dashboard with WebSockets, PostgreSQL & Dockerized Deployment'
    ]
  ),
  (
    'Frontend Developer',
    'Frontend',
    'Craft accessible, responsive, high-performance user interfaces, state management workflows, and modern design systems on the web.',
    '$70,000 - $120,000',
    '+19% YoY',
    ARRAY['HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Next.js', 'Tailwind CSS', 'Redux', 'REST API', 'Git', 'Testing'],
    ARRAY[
      'Interactive Design System & Component Library with Accessibility Audit & Unit Tests',
      'Full E-Commerce Storefront with Next.js SSR, Filtering, Cart Persistence & Performance Optimization'
    ]
  ),
  (
    'Backend Developer',
    'Backend',
    'Architect scalable server-side APIs, distributed services, authentication systems, database schemas, caching layers, and automated testing pipelines.',
    '$80,000 - $135,000',
    '+21% YoY',
    ARRAY['Node.js', 'Express', 'Python', 'Java', 'PostgreSQL', 'MongoDB', 'Redis', 'REST API', 'Docker', 'AWS', 'Git', 'CI/CD'],
    ARRAY[
      'High-Throughput Rate-Limited API Gateway with Redis Caching, JWT Auth & Swagger Docs',
      'Event-Driven Order & Notification Microservice with PostgreSQL Transactions & Docker Compose'
    ]
  ),
  (
    'Software Engineer',
    'Software Engineering',
    'Solve foundational computer science, systems design, and product engineering challenges across application logic, testing, data structures, and deployment.',
    '$80,000 - $140,000',
    '+25% YoY',
    ARRAY['JavaScript', 'Python', 'Java', 'C++', 'SQL', 'PostgreSQL', 'Git', 'REST API', 'Docker', 'Linux', 'Testing', 'CI/CD'],
    ARRAY[
      'Distributed URL Shortener & Telemetry Service with Load Testing & Automated CI Pipeline',
      'CLI + Web Code Quality & Dependency Analyzer with Modular Architecture & Integration Tests'
    ]
  ),
  (
    'Data Analyst',
    'Data',
    'Transform raw business and operational datasets into actionable insights using SQL queries, statistical analysis, spreadsheet modeling, and BI dashboards.',
    '$62,000 - $105,000',
    '+23% YoY',
    ARRAY['SQL', 'Python', 'Excel', 'Power BI', 'Tableau', 'Pandas', 'NumPy', 'PostgreSQL', 'Git'],
    ARRAY[
      'End-to-End Retail Revenue, Cohort & Churn BI Dashboard in Power BI + SQL Data Warehouse',
      'Automated Customer Funnel & Anomaly Analysis Pipeline using Python, Pandas & Jupyter'
    ]
  ),
  (
    'AI/ML Engineer',
    'AI / ML',
    'Build, fine-tune, evaluate, and productionize machine learning models, retrieval-augmented LLM pipelines, and scalable inference APIs.',
    '$95,000 - $160,000',
    '+36% YoY',
    ARRAY['Python', 'Machine Learning', 'Deep Learning', 'PyTorch', 'TensorFlow', 'Scikit-learn', 'Pandas', 'NumPy', 'NLP', 'LLM', 'FastAPI', 'Docker', 'SQL'],
    ARRAY[
      'Production RAG Document Intelligence Assistant with Vector Search, Evaluation Harness & FastAPI',
      'Predictive Demand Forecasting & Model Drift Monitoring Service Packaged in Docker'
    ]
  ),
  (
    'DevOps / Cloud Engineer',
    'Cloud / DevOps',
    'Automate infrastructure provisioning, container orchestration, observability, security hardening, and zero-downtime CI/CD delivery pipelines.',
    '$90,000 - $150,000',
    '+24% YoY',
    ARRAY['Linux', 'Docker', 'Kubernetes', 'AWS', 'Terraform', 'CI/CD', 'GitHub Actions', 'Jenkins', 'Git', 'Python', 'PostgreSQL'],
    ARRAY[
      'Infrastructure-as-Code Multi-Environment VPC & Kubernetes Cluster Deployed via Terraform',
      'Automated Zero-Downtime Blue/Green CI/CD Pipeline with Prometheus & Grafana Monitoring'
    ]
  )
ON CONFLICT (title) DO NOTHING;

COMMIT;
