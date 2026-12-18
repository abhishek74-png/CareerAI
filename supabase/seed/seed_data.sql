-- CareerAI Seed Data (30+ Jobs, 10+ Roles, 50+ Skills)

-- 1. Insert Skills
INSERT INTO skills (name, category, demand_level) VALUES
('JavaScript', 'Programming', 'High'),
('TypeScript', 'Programming', 'High'),
('Python', 'Programming', 'High'),
('Java', 'Programming', 'High'),
('C++', 'Programming', 'Medium'),
('React', 'Frontend', 'High'),
('Next.js', 'Frontend', 'High'),
('Vue.js', 'Frontend', 'Medium'),
('HTML5', 'Frontend', 'High'),
('CSS3', 'Frontend', 'High'),
('Tailwind CSS', 'Frontend', 'High'),
('Redux', 'Frontend', 'Medium'),
('Node.js', 'Backend', 'High'),
('Express.js', 'Backend', 'High'),
('NestJS', 'Backend', 'Medium'),
('Django', 'Backend', 'Medium'),
('Spring Boot', 'Backend', 'Medium'),
('REST APIs', 'Backend', 'High'),
('GraphQL', 'Backend', 'Medium'),
('MongoDB', 'Database', 'High'),
('PostgreSQL', 'Database', 'High'),
('MySQL', 'Database', 'High'),
('Redis', 'Database', 'High'),
('Firebase', 'Database', 'Medium'),
('Supabase', 'Database', 'High'),
('Docker', 'Cloud', 'High'),
('Kubernetes', 'Cloud', 'Medium'),
('AWS', 'Cloud', 'High'),
('GCP', 'Cloud', 'Medium'),
('Azure', 'Cloud', 'Medium'),
('CI/CD', 'Cloud', 'High'),
('Git', 'Tools', 'High'),
('GitHub', 'Tools', 'High'),
('Linux', 'Tools', 'High'),
('Webpack', 'Tools', 'Low'),
('Vite', 'Tools', 'High'),
('Jest', 'Tools', 'Medium'),
('Cypress', 'Tools', 'Medium'),
('Postman', 'Tools', 'High'),
('Figma', 'Tools', 'Medium'),
('Microservices', 'Backend', 'High'),
('System Design', 'Backend', 'High'),
('Data Analysis', 'Data', 'High'),
('Pandas', 'Data', 'Medium'),
('SQL', 'Database', 'High'),
('Agile/Scrum', 'Soft Skills', 'High'),
('Communication', 'Soft Skills', 'High'),
('Problem Solving', 'Soft Skills', 'High'),
('Team Collaboration', 'Soft Skills', 'High'),
('Critical Thinking', 'Soft Skills', 'High')
ON CONFLICT (name) DO NOTHING;

-- 2. Insert Career Roles
INSERT INTO career_roles (title, category, description, avg_salary, growth_rate, required_skills, recommended_projects) VALUES
('Full Stack Developer', 'Software Engineering', 'Builds both client-facing frontend applications and server-side backend systems.', '$85,000 - $130,000', '+22%', ARRAY['JavaScript', 'React', 'Node.js', 'Express.js', 'PostgreSQL', 'Git', 'REST APIs'], ARRAY['E-Commerce Platform', 'SaaS Dashboard with Auth', 'Real-time Chat App']),
('Frontend Developer', 'Frontend', 'Specializes in crafting interactive, high-performance web user interfaces.', '$75,000 - $115,000', '+18%', ARRAY['JavaScript', 'React', 'TypeScript', 'HTML5', 'CSS3', 'Tailwind CSS', 'Git'], ARRAY['Interactive Portfolio', 'Kanban Task Board', 'Component Design System']),
('Backend Developer', 'Backend', 'Focuses on API integration, server logic, databases, security, and microservices.', '$80,000 - $125,000', '+20%', ARRAY['Node.js', 'Express.js', 'PostgreSQL', 'MongoDB', 'Redis', 'Docker', 'REST APIs'], ARRAY['E-Commerce Backend API', 'Authentication Microservice', 'File Streaming Service']),
('MERN Stack Developer', 'Software Engineering', 'Builds full-stack web apps using MongoDB, Express, React, and Node.js.', '$82,000 - $120,000', '+24%', ARRAY['MongoDB', 'Express.js', 'React', 'Node.js', 'JavaScript', 'Redux', 'REST APIs'], ARRAY['Social Media App', 'Job Portal System', 'Blogging Platform']),
('DevOps Engineer', 'Cloud & Infrastructure', 'Automates cloud infrastructure, deployment pipelines, CI/CD, and server monitoring.', '$90,000 - $140,000', '+25%', ARRAY['Docker', 'Kubernetes', 'AWS', 'CI/CD', 'Linux', 'Git', 'Terraform'], ARRAY['CI/CD Pipeline Automation', 'Kubernetes Cluster Setup', 'Infrastructure as Code']),
('Data Analyst', 'Data Science', 'Transforms complex datasets into business intelligence, reports, and visual metrics.', '$70,000 - $105,000', '+23%', ARRAY['SQL', 'Python', 'Pandas', 'Data Analysis', 'PostgreSQL', 'Excel'], ARRAY['Sales Dashboard Analytics', 'Customer Churn Analysis', 'Financial Trends Visualization']),
('UI Developer / Designer', 'Design & Frontend', 'Bridges the gap between UI/UX design wireframes and responsive React code.', '$70,000 - $110,000', '+16%', ARRAY['Figma', 'HTML5', 'CSS3', 'Tailwind CSS', 'React', 'JavaScript'], ARRAY['Design System Library', 'Landing Page Wireframe to Code', 'Mobile First Dashboard']),
('Cloud Solutions Architect', 'Cloud', 'Designs resilient, scalable multi-cloud architectures and enterprise SaaS infra.', '$110,000 - $160,000', '+28%', ARRAY['AWS', 'Docker', 'Kubernetes', 'System Design', 'Microservices', 'Linux'], ARRAY['Multi-Region Cloud Infra', 'Disaster Recovery Setup', 'Serverless API Gateway']),
('Mobile App Developer', 'Mobile', 'Develops cross-platform or native Android and iOS mobile applications.', '$78,000 - $120,000', '+19%', ARRAY['React Native', 'JavaScript', 'TypeScript', 'REST APIs', 'Git'], ARRAY['Fitness Tracking App', 'E-Commerce Mobile Storefront', 'Weather App']),
('Software Quality Engineer', 'Testing', 'Designs automated test suites, end-to-end integration tests, and QA pipelines.', '$68,000 - $100,000', '+15%', ARRAY['Jest', 'Cypress', 'JavaScript', 'Git', 'CI/CD', 'REST APIs'], ARRAY['E2E Test Suite for SaaS', 'API Automation Test Framework', 'Performance Load Testing'])
ON CONFLICT (title) DO NOTHING;

-- 3. Insert 30 Jobs
INSERT INTO jobs (title, company, company_logo, location, work_mode, employment_type, experience_required, salary_range, description, required_skills, preferred_skills, education_required, application_url) VALUES
('Junior React Developer', 'TechNova Solutions', 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=100&auto=format&fit=crop&q=60', 'Bangalore, India', 'Hybrid', 'Full-time', '0-1 years', '$8,000 - $12,000 / yr', 'Seeking a passionate Junior React Developer to build dynamic SaaS user interfaces. You will collaborate with UI designers and backend engineers to implement pixel-perfect web pages.', ARRAY['React', 'JavaScript', 'HTML5', 'CSS3', 'Git'], ARRAY['Tailwind CSS', 'Redux', 'TypeScript'], 'B.Tech / B.E in CS/IT', 'https://careers.technova.example/apply/react-jr'),

('Full Stack Web Developer (MERN)', 'Apex Cloud Labs', 'https://images.unsplash.com/photo-1572021335469-31706a17aaef?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '0-2 years', '$12,000 - $18,000 / yr', 'Join our core engineering team building high-throughput web applications. Responsible for REST API backend logic in Node.js and frontend views in React.', ARRAY['MongoDB', 'Express.js', 'React', 'Node.js', 'JavaScript'], ARRAY['PostgreSQL', 'Docker', 'AWS'], 'B.Tech / BCA / MCA', 'https://apexcloud.example/careers/fullstack-mern'),

('Associate Backend Engineer', 'DataPulse Systems', 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=100&auto=format&fit=crop&q=60', 'Hyderabad, India', 'Onsite', 'Full-time', '0-2 years', '$10,000 - $15,000 / yr', 'We are looking for an Associate Backend Engineer with strong fundamentals in Node.js, Express, and Relational Databases. Help scale enterprise APIs.', ARRAY['Node.js', 'Express.js', 'PostgreSQL', 'REST APIs', 'SQL'], ARRAY['Redis', 'Docker', 'Linux'], 'B.Tech in CS/IT/EC', 'https://datapulse.example/jobs/backend-associate'),

('Frontend Engineer - React / Next.js', 'Veloce Digital', 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '1-2 years', '$14,000 - $20,000 / yr', 'Craft responsive, high-performance web experiences using React and Next.js. You will work on state management, SSR, and micro-interactions.', ARRAY['React', 'Next.js', 'TypeScript', 'Tailwind CSS', 'JavaScript'], ARRAY['GraphQL', 'Jest', 'Figma'], 'B.Tech / B.Sc Computer Science', 'https://veloce.example/careers/frontend-engineer'),

('DevOps & Cloud Engineer Associate', 'CloudScale Global', 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=100&auto=format&fit=crop&q=60', 'Pune, India', 'Hybrid', 'Full-time', '0-2 years', '$11,000 - $16,000 / yr', 'Help manage containerized deployments, automated CI/CD pipelines, and cloud security monitoring on AWS & Docker environments.', ARRAY['Docker', 'AWS', 'Linux', 'Git', 'CI/CD'], ARRAY['Kubernetes', 'Terraform', 'Python'], 'B.Tech / B.E in CS/IT/ECE', 'https://cloudscale.example/apply/devops-assoc'),

('Data Analyst Trainee', 'Analytics Horizon', 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=100&auto=format&fit=crop&q=60', 'Mumbai, India', 'Hybrid', 'Full-time', '0-1 years', '$7,000 - $11,000 / yr', 'Analyze structured data, extract actionable insights, and design automated metrics dashboards using SQL, Python, and Excel.', ARRAY['SQL', 'Python', 'Data Analysis', 'Communication'], ARRAY['Pandas', 'PostgreSQL', 'PowerBI'], 'B.Tech / B.Sc Stats/Maths/CS', 'https://analyticshorizon.example/careers/data-analyst'),

('Software Engineer - Entry Level', 'InnoWave Technologies', 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=100&auto=format&fit=crop&q=60', 'Bangalore, India', 'Onsite', 'Full-time', '0-1 years', '$9,000 - $14,000 / yr', 'Generalist Software Engineering role for fresh graduates. Solve complex algorithmic challenges and work on modern web technologies.', ARRAY['JavaScript', 'Java', 'SQL', 'Git', 'Problem Solving'], ARRAY['React', 'Node.js', 'C++'], 'B.Tech CS/IT graduating 2025/2026', 'https://innowave.example/graduates/software-engineer'),

('UI/UX Frontend Developer', 'DesignCraft Studio', 'https://images.unsplash.com/photo-1542744094-3a3172720189?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '0-2 years', '$10,000 - $15,000 / yr', 'Translate design prototypes into interactive React components. Strong CSS, animation, and web accessibility skills are required.', ARRAY['HTML5', 'CSS3', 'Tailwind CSS', 'React', 'Figma'], ARRAY['TypeScript', 'Vite', 'Framer Motion'], 'B.Tech / B.Des / BCA', 'https://designcraft.example/apply/ui-frontend'),

('Junior Node.js API Developer', 'CyberShield Security', 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=100&auto=format&fit=crop&q=60', 'Gurgaon, India', 'Hybrid', 'Full-time', '0-2 years', '$11,000 - $16,000 / yr', 'Develop secure RESTful microservices in Node.js and Express. Ensure strict authentication, rate limiting, and database query optimization.', ARRAY['Node.js', 'Express.js', 'MongoDB', 'REST APIs', 'Git'], ARRAY['Redis', 'JWT', 'TypeScript'], 'B.Tech / M.Tech Computer Science', 'https://cybershield.example/jobs/nodejs-api'),

('Full Stack Trainee Developer', 'NextGen Softwares', 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=100&auto=format&fit=crop&q=60', 'Chennai, India', 'Onsite', 'Full-time', '0-1 years', '$8,000 - $12,000 / yr', 'Fast-paced graduate development program. Rotate through frontend (React) and backend (Node.js/SQL) engineering squads.', ARRAY['JavaScript', 'React', 'Node.js', 'SQL', 'Git'], ARRAY['Express.js', 'PostgreSQL'], 'B.Tech / B.E all streams', 'https://nextgen.example/trainee/fullstack'),

('React Native Mobile Developer', 'MobilityOne', 'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '1-2 years', '$13,000 - $19,000 / yr', 'Develop cross-platform mobile apps for iOS and Android using React Native. Integrate REST endpoints and local state management.', ARRAY['React Native', 'JavaScript', 'TypeScript', 'REST APIs'], ARRAY['Redux', 'Git', 'Firebase'], 'B.Tech / BCA', 'https://mobilityone.example/careers/rn-dev'),

('Database Developer & Administrator', 'DataVault Inc', 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=100&auto=format&fit=crop&q=60', 'Noida, India', 'Hybrid', 'Full-time', '0-2 years', '$10,000 - $15,000 / yr', 'Design relational database schemas, write optimized SQL queries, manage indexing and database backups in PostgreSQL & MySQL.', ARRAY['PostgreSQL', 'MySQL', 'SQL', 'Database'], ARRAY['Redis', 'Linux', 'Python'], 'B.Tech CS / MCA', 'https://datavault.example/jobs/db-developer'),

('QA Automation Engineer', 'TestMind Labs', 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=100&auto=format&fit=crop&q=60', 'Bangalore, India', 'Hybrid', 'Full-time', '0-2 years', '$9,000 - $14,000 / yr', 'Build automated web and API test suites using Cypress, Jest, and Postman. Integrate test steps into Github Actions CI/CD.', ARRAY['JavaScript', 'Jest', 'Cypress', 'Postman', 'Git'], ARRAY['CI/CD', 'Node.js'], 'B.Tech in CS/IT', 'https://testmind.example/careers/qa-auto'),

('Junior Python / Django Developer', 'PyTech AI', 'https://images.unsplash.com/photo-1526379095098-d400fd0bf935?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '0-2 years', '$11,000 - $17,000 / yr', 'Build clean Python backend web applications using Django and PostgreSQL. Implement ORM queries and backend security.', ARRAY['Python', 'Django', 'PostgreSQL', 'REST APIs', 'Git'], ARRAY['Docker', 'Redis', 'Linux'], 'B.Tech / B.Sc Computer Science', 'https://pytech.example/careers/python-django'),

('Associate Cloud Engineer', 'SkyNet Infrastructure', 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=100&auto=format&fit=crop&q=60', 'Bangalore, India', 'Onsite', 'Full-time', '0-2 years', '$12,000 - $17,000 / yr', 'Provision, monitor, and maintain AWS cloud resources. Configure IAM permissions, VPC networks, and serverless Lambda functions.', ARRAY['AWS', 'Linux', 'Git', 'CI/CD'], ARRAY['Docker', 'Python', 'Terraform'], 'B.Tech / B.E in CS/IT/ECE', 'https://skynet.example/jobs/cloud-engineer'),

('Web Developer (Vue.js / Node)', 'CreativeCode', 'https://images.unsplash.com/photo-1498050108023-c5249f4df085?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '0-2 years', '$9,000 - $14,000 / yr', 'Build lightweight web products using Vue.js frontend and Node.js backend. Great opportunity for versatile developers.', ARRAY['Vue.js', 'JavaScript', 'Node.js', 'HTML5', 'CSS3'], ARRAY['Express.js', 'MongoDB', 'Git'], 'B.Tech / BCA', 'https://creativecode.example/careers/vue-node'),

('Junior Data Engineer', 'BigData Dynamics', 'https://images.unsplash.com/photo-1504868584819-f8e8b4b6d7e3?w=100&auto=format&fit=crop&q=60', 'Hyderabad, India', 'Hybrid', 'Full-time', '0-2 years', '$11,000 - $16,000 / yr', 'Design ETL data pipelines, extract raw unstructured data into PostgreSQL data warehouses using Python scripts.', ARRAY['Python', 'SQL', 'PostgreSQL', 'Data Analysis'], ARRAY['Pandas', 'Docker', 'Linux'], 'B.Tech CS / IT', 'https://bigdata.example/jobs/jr-data-engineer'),

('Frontend React Intern / Trainee', 'StartupX', 'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Internship', 'Fresh Graduate', '$5,000 - $8,000 / yr', 'Paid internship for fresh graduates passionate about React.js. Learn production workflow, code reviews, and UI styling.', ARRAY['React', 'JavaScript', 'HTML5', 'CSS3', 'Git'], ARRAY['Tailwind CSS', 'Vite'], 'B.Tech / BCA graduating 2025/2026', 'https://startupx.example/interns/react'),

('Node.js Backend Developer', 'FinTech Express', 'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?w=100&auto=format&fit=crop&q=60', 'Mumbai, India', 'Hybrid', 'Full-time', '1-2 years', '$14,000 - $20,000 / yr', 'Build secure payment processing REST microservices in Express.js. Maintain zero-downtime database interactions in PostgreSQL.', ARRAY['Node.js', 'Express.js', 'PostgreSQL', 'Redis', 'REST APIs'], ARRAY['Microservices', 'Docker', 'AWS'], 'B.Tech CS / IT', 'https://fintechexpress.example/careers/backend'),

('TypeScript & GraphQL Engineer', 'GraphLabs', 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '1-2 years', '$15,000 - $22,000 / yr', 'Develop type-safe API gateways using TypeScript, GraphQL, Node.js, and Apollo Server.', ARRAY['TypeScript', 'GraphQL', 'Node.js', 'REST APIs', 'Git'], ARRAY['React', 'PostgreSQL', 'Docker'], 'B.Tech Computer Science', 'https://graphlabs.example/careers/ts-graphql'),

('Full Stack Software Engineer', 'OmniTech Solutions', 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=100&auto=format&fit=crop&q=60', 'Bangalore, India', 'Hybrid', 'Full-time', '1-3 years', '$15,000 - $24,000 / yr', 'Engineers needed to work across React frontend and Node.js backend. Experience with cloud deployments and SQL is a plus.', ARRAY['React', 'Node.js', 'Express.js', 'PostgreSQL', 'JavaScript', 'Git'], ARRAY['Docker', 'AWS', 'Tailwind CSS'], 'B.Tech CS / IT', 'https://omnitech.example/jobs/fullstack-eng'),

('Cybersecurity Analyst Trainee', 'SecureCore Solutions', 'https://images.unsplash.com/photo-1563986768609-322da13575f3?w=100&auto=format&fit=crop&q=60', 'Delhi NCR, India', 'Onsite', 'Full-time', '0-1 years', '$8,000 - $13,000 / yr', 'Monitor network logs, audit software vulnerabilities, perform security scanning, and enforce JWT / OAuth compliance.', ARRAY['Linux', 'Python', 'Communication', 'Problem Solving'], ARRAY['Git', 'REST APIs'], 'B.Tech CS / IT / Cyber Security', 'https://securecore.example/trainee/sec-analyst'),

('Graduate Software Engineer (Java)', 'Enterprise Software Corp', 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=100&auto=format&fit=crop&q=60', 'Pune, India', 'Hybrid', 'Full-time', '0-1 years', '$10,000 - $14,000 / yr', 'Work on enterprise Spring Boot microservices. Perform unit testing, database modeling in MySQL, and bug fixing.', ARRAY['Java', 'Spring Boot', 'MySQL', 'SQL', 'Git'], ARRAY['REST APIs', 'Docker', 'Microservices'], 'B.Tech / M.Tech CS', 'https://enterprisecorp.example/careers/java-grad'),

('UI Developer - Tailwind & React', 'PixelPerfect Digital', 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '0-2 years', '$9,500 - $14,500 / yr', 'Build component libraries, accessibility compliance, clean Tailwind utility styling, and sleek dark modes.', ARRAY['React', 'Tailwind CSS', 'HTML5', 'CSS3', 'JavaScript'], ARRAY['Figma', 'TypeScript', 'Vite'], 'B.Tech / B.Sc / BCA', 'https://pixelperfect.example/apply/ui-dev'),

('Junior Cloud DevOps Automation Specialist', 'AutoCloud Infra', 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=100&auto=format&fit=crop&q=60', 'Bangalore, India', 'Hybrid', 'Full-time', '0-2 years', '$12,000 - $17,000 / yr', 'Script CI/CD build scripts in Github Actions, manage Docker containers, and provision cloud VMs.', ARRAY['Docker', 'CI/CD', 'Git', 'Linux', 'AWS'], ARRAY['Kubernetes', 'Python', 'Bash'], 'B.Tech in CS / IT / ECE', 'https://autocloud.example/jobs/devops-specialist'),

('System Administrator & Support Engineer', 'ITOps Systems', 'https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=100&auto=format&fit=crop&q=60', 'Kolkata, India', 'Onsite', 'Full-time', '0-1 years', '$6,500 - $10,000 / yr', 'Provide server infrastructure management, Linux terminal support, and database query maintenance.', ARRAY['Linux', 'SQL', 'Communication', 'Git'], ARRAY['Python', 'PostgreSQL'], 'B.Tech / B.Sc IT / BCA', 'https://itops.example/careers/sysadmin'),

('Junior Data Scientist', 'AI Mindworks', 'https://images.unsplash.com/photo-1535378917042-10a22c95931a?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '0-2 years', '$13,000 - $19,000 / yr', 'Apply machine learning models, Pandas data cleaning, and NLP text extraction for automated candidate recommendation engines.', ARRAY['Python', 'Pandas', 'SQL', 'Data Analysis', 'Problem Solving'], ARRAY['PostgreSQL', 'Docker', 'REST APIs'], 'B.Tech CS / AI / Data Science', 'https://aimindworks.example/careers/jr-data-scientist'),

('Front-End Engineer (React + Redux)', 'Streamline Apps', 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=100&auto=format&fit=crop&q=60', 'Bangalore, India', 'Hybrid', 'Full-time', '1-2 years', '$12,000 - $18,000 / yr', 'Manage complex state architecture in React apps using Redux Toolkit, React Query, and REST endpoints.', ARRAY['React', 'Redux', 'JavaScript', 'HTML5', 'CSS3'], ARRAY['TypeScript', 'Tailwind CSS', 'Jest'], 'B.Tech CS / IT', 'https://streamline.example/jobs/frontend-redux'),

('Full Stack Web Developer (Python + React)', 'PyReact Solutions', 'https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?w=100&auto=format&fit=crop&q=60', 'Remote', 'Remote', 'Full-time', '0-2 years', '$12,500 - $18,500 / yr', 'Build modern full-stack web products with Python (FastAPI/Django) backend and React frontend.', ARRAY['Python', 'React', 'JavaScript', 'PostgreSQL', 'REST APIs'], ARRAY['Docker', 'Tailwind CSS', 'Git'], 'B.Tech / MCA', 'https://pyreact.example/careers/fullstack'),

('Software Development Engineer in Test (SDET)', 'QualityCode Labs', 'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=100&auto=format&fit=crop&q=60', 'Hyderabad, India', 'Hybrid', 'Full-time', '0-2 years', '$10,000 - $15,000 / yr', 'Write automation testing frameworks in JavaScript and Python for high-performance SaaS applications.', ARRAY['JavaScript', 'Python', 'Jest', 'Cypress', 'Git'], ARRAY['Postman', 'CI/CD', 'Linux'], 'B.Tech CS / IT', 'https://qualitycode.example/apply/sdet');
