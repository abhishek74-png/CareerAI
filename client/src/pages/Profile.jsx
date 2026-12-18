import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { profileService } from '../services/profileService';
import SkillBadge from '../components/SkillBadge';
import { 
  User, 
  Save, 
  CheckCircle2, 
  AlertCircle, 
  GraduationCap, 
  Code, 
  FolderGit2, 
  Briefcase, 
  Plus, 
  Trash2, 
  Globe, 
  Github, 
  Linkedin,
  Sparkles,
  MapPin,
  Building2,
  Calendar,
  Layers
} from 'lucide-react';

export default function Profile() {
  const { user, updateProfileState } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Core Profile Data
  const [profileData, setProfileData] = useState({
    full_name: user?.full_name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    location: user?.location || '',
    headline: user?.headline || '',
    bio: user?.bio || '',
    experience_level: user?.experience_level || 'Fresh Graduate',
    preferred_roles: user?.preferred_roles || ['Full Stack Developer'],
    preferred_locations: user?.preferred_locations || ['Remote'],
    work_preference: user?.work_preference || 'Remote',
    preferred_technologies: user?.preferred_technologies || ['React', 'Node.js'],
    github_url: user?.github_url || '',
    linkedin_url: user?.linkedin_url || '',
    portfolio_url: user?.portfolio_url || ''
  });

  // 2. Sub-Entities
  const [educationList, setEducationList] = useState([]);
  const [userSkillsList, setUserSkillsList] = useState([]);
  const [projectsList, setProjectsList] = useState([]);
  const [experienceList, setExperienceList] = useState([]);

  // 3. New Entry Forms State
  const [newSkill, setNewSkill] = useState({ name: '', proficiency: 'Intermediate', category: 'Technical' });
  const [newEdu, setNewEdu] = useState({ degree: '', institution: '', field_of_study: '', start_date: '', end_date: '', graduation_year: '2025', grade_gpa: '', description: '' });
  const [newProj, setNewProj] = useState({ title: '', description: '', technologies: '', project_url: '', github_url: '' });
  const [newExp, setNewExp] = useState({ company: '', position: '', start_date: '', end_date: '', duration: '', description: '', technologies: '' });

  const [activeTab, setActiveTab] = useState('general');

  // Load existing profile and sub-entities on mount
  useEffect(() => {
    const userId = user?.user_id || user?.id;
    if (userId) {
      loadProfileData(userId);
    } else {
      setLoading(false);
    }
  }, [user?.user_id, user?.id]);

  const loadProfileData = async (userId) => {
    setLoading(true);
    try {
      const data = await profileService.getFullProfile(userId);
      if (data) {
        if (data.profile) {
          setProfileData({
            full_name: data.profile.full_name || user?.full_name || '',
            email: data.profile.email || user?.email || '',
            phone: data.profile.phone || '',
            location: data.profile.location || '',
            headline: data.profile.headline || '',
            bio: data.profile.bio || '',
            experience_level: data.profile.experience_level || 'Fresh Graduate',
            preferred_roles: Array.isArray(data.profile.preferred_roles) ? data.profile.preferred_roles : ['Full Stack Developer'],
            preferred_locations: Array.isArray(data.profile.preferred_locations) ? data.profile.preferred_locations : ['Remote'],
            work_preference: data.profile.work_preference || 'Remote',
            preferred_technologies: Array.isArray(data.profile.preferred_technologies) ? data.profile.preferred_technologies : ['React', 'Node.js'],
            github_url: data.profile.github_url || '',
            linkedin_url: data.profile.linkedin_url || '',
            portfolio_url: data.profile.portfolio_url || ''
          });
        }
        setEducationList(data.education || []);
        setUserSkillsList(data.userSkills || []);
        setProjectsList(data.projects || []);
        setExperienceList(data.experience || []);
      }
    } catch (err) {
      console.error('Failed to load profile details:', err);
      setErrorMsg('Failed to load profile details from Supabase.');
    } finally {
      setLoading(false);
    }
  };

  // Save Profile Handler
  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    const userId = user?.user_id || user?.id;
    if (!userId) {
      setErrorMsg('User identity not found. Please log in.');
      setSaving(false);
      return;
    }

    try {
      const res = await profileService.updateProfile(userId, profileData);
      if (res.success) {
        updateProfileState(profileData);
        setSuccessMsg('Profile saved to Supabase successfully!');
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg(res.error || 'Failed to save profile to Supabase.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'An unexpected error occurred during save.');
    } finally {
      setSaving(false);
    }
  };

  // Add Skill
  const handleAddSkill = async () => {
    if (!newSkill.name.trim()) return;
    const profileId = user?.id || user?.user_id;
    const res = await profileService.addSkill(profileId, {
      skill_name: newSkill.name.trim(),
      proficiency: newSkill.proficiency,
      category: newSkill.category
    });

    if (res.success && res.data) {
      setUserSkillsList(prev => [...prev, res.data]);
      setNewSkill({ name: '', proficiency: 'Intermediate', category: 'Technical' });
      setSuccessMsg('Skill added successfully!');
      setTimeout(() => setSuccessMsg(''), 3000);
    }
  };

  // Delete Skill
  const handleDeleteSkill = async (skillId) => {
    await profileService.deleteSkill(skillId);
    setUserSkillsList(prev => prev.filter(s => s.id !== skillId));
  };

  // Add Education
  const handleAddEducation = async () => {
    if (!newEdu.degree.trim() || !newEdu.institution.trim()) return;
    const profileId = user?.id || user?.user_id;
    const res = await profileService.addEducation(profileId, newEdu);
    if (res.success && res.data) {
      setEducationList(prev => [res.data, ...prev]);
    }
    setNewEdu({ degree: '', institution: '', field_of_study: '', start_date: '', end_date: '', graduation_year: '2025', grade_gpa: '', description: '' });
  };

  // Delete Education
  const handleDeleteEducation = async (eduId) => {
    await profileService.deleteEducation(eduId);
    setEducationList(prev => prev.filter(e => e.id !== eduId));
  };

  // Add Project
  const handleAddProject = async () => {
    if (!newProj.title.trim()) return;
    const profileId = user?.id || user?.user_id;
    const res = await profileService.addProject(profileId, newProj);
    if (res.success && res.data) {
      setProjectsList(prev => [res.data, ...prev]);
    }
    setNewProj({ title: '', description: '', technologies: '', project_url: '', github_url: '' });
  };

  // Delete Project
  const handleDeleteProject = async (projId) => {
    await profileService.deleteProject(projId);
    setProjectsList(prev => prev.filter(p => p.id !== projId));
  };

  // Add Experience
  const handleAddExperience = async () => {
    if (!newExp.company.trim() || !newExp.position.trim()) return;
    const profileId = user?.id || user?.user_id;
    const res = await profileService.addExperience(profileId, newExp);
    if (res.success && res.data) {
      setExperienceList(prev => [res.data, ...prev]);
    }
    setNewExp({ company: '', position: '', start_date: '', end_date: '', duration: '', description: '', technologies: '' });
  };

  // Delete Experience
  const handleDeleteExperience = async (expId) => {
    await profileService.deleteExperience(expId);
    setExperienceList(prev => prev.filter(e => e.id !== expId));
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-powder-blue/20 border-t-powder-blue rounded-full animate-spin" />
        <span className="text-xs font-bold uppercase tracking-wider text-powder-blue">Loading Candidate Profile from Supabase...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      
      {/* Action Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-white flex items-center gap-2">
            <User className="w-6 h-6 text-powder-blue" /> Candidate Profile & Career Specifications
          </h1>
          <p className="text-xs font-medium text-slate-400">
            Manage personal credentials, technical skills, projects, and career preferences connected to Supabase.
          </p>
        </div>

        <button 
          onClick={handleSaveProfile} 
          disabled={saving} 
          className="glow-brand-button text-xs py-2.5 px-5 rounded-xl flex items-center gap-1.5 font-bold uppercase tracking-wider disabled:opacity-50"
        >
          <Save className="w-4 h-4" /> {saving ? 'SAVING TO SUPABASE...' : 'SAVE ALL CHANGES ›'}
        </button>
      </div>

      {/* Feedback Banners */}
      {successMsg && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-300 flex items-center gap-2 rounded-xl">
          <CheckCircle2 className="w-4.5 h-4.5 text-emerald-400" /> {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-300 flex items-center gap-2 rounded-xl">
          <AlertCircle className="w-4.5 h-4.5 text-red-400" /> {errorMsg}
        </div>
      )}

      {/* Tabs Bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-powder-blue/20 pb-2 text-xs font-bold uppercase tracking-wider">
        {[
          { id: 'general', label: 'General Info', icon: User },
          { id: 'education', label: 'Education (' + educationList.length + ')', icon: GraduationCap },
          { id: 'skills', label: 'Skills (' + userSkillsList.length + ')', icon: Code },
          { id: 'projects', label: 'Projects (' + projectsList.length + ')', icon: FolderGit2 },
          { id: 'experience', label: 'Experience (' + experienceList.length + ')', icon: Briefcase },
          { id: 'preferences', label: 'Preferences', icon: Sparkles }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                isActive
                  ? 'bg-powder-blue/20 text-powder-blue border border-powder-blue/30 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: GENERAL INFO */}
      {activeTab === 'general' && (
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-powder-blue/20 space-y-6">
          <h3 className="text-sm font-bold uppercase text-white border-b border-white/10 pb-2">
            Personal & Contact Specifications
          </h3>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Full Name</label>
              <input
                type="text"
                value={profileData.full_name}
                onChange={(e) => setProfileData({ ...profileData, full_name: e.target.value })}
                className="input-field"
                placeholder="Full Name"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Email Address</label>
              <input
                type="email"
                readOnly
                value={profileData.email}
                className="input-field opacity-60 cursor-not-allowed"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Phone Number</label>
              <input
                type="text"
                value={profileData.phone}
                onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                className="input-field"
                placeholder="+91 9876543210"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Location</label>
              <input
                type="text"
                value={profileData.location}
                onChange={(e) => setProfileData({ ...profileData, location: e.target.value })}
                className="input-field"
                placeholder="Bangalore, India"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Professional Headline</label>
            <input
              type="text"
              value={profileData.headline}
              onChange={(e) => setProfileData({ ...profileData, headline: e.target.value })}
              className="input-field"
              placeholder="e.g. Full Stack Developer | React & Node.js Specialist"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Professional Summary / Bio</label>
            <textarea
              rows={3}
              value={profileData.bio}
              onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })}
              className="input-field resize-none"
              placeholder="Passionate computer science student building full-stack web applications..."
            />
          </div>

          {/* Social Links */}
          <div className="space-y-4 pt-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-powder-blue">Social Links & Portfolio</h4>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="relative flex items-center">
                <Github className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  placeholder="GitHub URL"
                  value={profileData.github_url}
                  onChange={(e) => setProfileData({ ...profileData, github_url: e.target.value })}
                  className="input-field input-field-with-icon pl-10 text-xs"
                />
              </div>
              <div className="relative flex items-center">
                <Linkedin className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  placeholder="LinkedIn URL"
                  value={profileData.linkedin_url}
                  onChange={(e) => setProfileData({ ...profileData, linkedin_url: e.target.value })}
                  className="input-field input-field-with-icon pl-10 text-xs"
                />
              </div>
              <div className="relative flex items-center">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Portfolio URL"
                  value={profileData.portfolio_url}
                  onChange={(e) => setProfileData({ ...profileData, portfolio_url: e.target.value })}
                  className="input-field input-field-with-icon pl-10 text-xs"
                />
              </div>
            </div>
          </div>

        </div>
      )}

      {/* SECTION 2: EDUCATION */}
      {activeTab === 'education' && (
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-powder-blue/20 space-y-6">
          <h3 className="text-sm font-bold uppercase text-white border-b border-white/10 pb-2">
            Education Credentials
          </h3>

          {/* Add Education Form */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-powder-blue/20 space-y-3">
            <span className="text-xs font-bold uppercase text-powder-blue block">Add New Education</span>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Degree (e.g. B.Tech Computer Science)"
                value={newEdu.degree}
                onChange={(e) => setNewEdu({ ...newEdu, degree: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="Institution (e.g. State Institute)"
                value={newEdu.institution}
                onChange={(e) => setNewEdu({ ...newEdu, institution: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Field of Study"
                value={newEdu.field_of_study}
                onChange={(e) => setNewEdu({ ...newEdu, field_of_study: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="Start Date (e.g. 2021)"
                value={newEdu.start_date}
                onChange={(e) => setNewEdu({ ...newEdu, start_date: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="End Date (e.g. 2025)"
                value={newEdu.end_date}
                onChange={(e) => setNewEdu({ ...newEdu, end_date: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="number"
                placeholder="Graduation Year (e.g. 2025)"
                value={newEdu.graduation_year}
                onChange={(e) => setNewEdu({ ...newEdu, graduation_year: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="Grade / GPA"
                value={newEdu.grade_gpa}
                onChange={(e) => setNewEdu({ ...newEdu, grade_gpa: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Description or key coursework..."
              value={newEdu.description}
              onChange={(e) => setNewEdu({ ...newEdu, description: e.target.value })}
              className="input-field text-xs resize-none"
            />
            <button onClick={handleAddEducation} className="glow-brand-button text-xs py-2 px-4 rounded-lg font-bold flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Save Education Entry
            </button>
          </div>

          {/* Education List or Empty State */}
          <div className="space-y-3">
            {educationList.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-powder-blue/20 rounded-xl space-y-2 bg-slate-950/40">
                <GraduationCap className="w-8 h-8 text-powder-blue/50 mx-auto" />
                <p className="text-xs text-slate-400 font-semibold">No education credentials added yet.</p>
                <p className="text-[11px] text-slate-500">Fill in your degree and institution above to add education records to Supabase.</p>
              </div>
            ) : (
              educationList.map(edu => (
                <div key={edu.id} className="p-4 rounded-xl bg-[#141c2e]/80 border border-powder-blue/15 flex items-center justify-between">
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-white uppercase">{edu.degree}</h4>
                    <p className="text-xs text-powder-blue font-semibold">{edu.institution}</p>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2">
                      <span>{edu.start_date || '2021'} - {edu.end_date || edu.graduation_year || '2025'}</span>
                      {edu.field_of_study && <span>• {edu.field_of_study}</span>}
                      {edu.grade_gpa && <span className="text-emerald-400 font-bold">• GPA: {edu.grade_gpa}</span>}
                    </div>
                    {edu.description && <p className="text-xs text-slate-300 pt-1">{edu.description}</p>}
                  </div>
                  <button onClick={() => handleDeleteEducation(edu.id)} className="p-2 text-slate-400 hover:text-red-400 transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: SKILLS MANAGEMENT */}
      {activeTab === 'skills' && (
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-powder-blue/20 space-y-6">
          <h3 className="text-sm font-bold uppercase text-white border-b border-white/10 pb-2">
            Technical & Soft Skills Management
          </h3>

          {/* Add Skill Form with Level Selection */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-powder-blue/20 space-y-3">
            <span className="text-xs font-bold uppercase text-powder-blue block">Add Skill with Skill Level</span>
            <div className="grid sm:grid-cols-12 gap-2">
              <input
                type="text"
                placeholder="Skill name (e.g. React, PostgreSQL, Docker)"
                value={newSkill.name}
                onChange={(e) => setNewSkill({ ...newSkill, name: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSkill())}
                className="input-field text-xs sm:col-span-6"
              />
              <select
                value={newSkill.proficiency}
                onChange={(e) => setNewSkill({ ...newSkill, proficiency: e.target.value })}
                className="input-field text-xs sm:col-span-4 bg-slate-900"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
                <option value="Expert">Expert</option>
              </select>
              <button onClick={handleAddSkill} className="glow-brand-button text-xs py-2 px-4 rounded-lg font-bold sm:col-span-2 flex items-center justify-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add Skill
              </button>
            </div>
          </div>

          {/* Skills Grid or Empty State */}
          <div className="space-y-3">
            {userSkillsList.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-powder-blue/20 rounded-xl space-y-2 bg-slate-950/40">
                <Code className="w-8 h-8 text-powder-blue/50 mx-auto" />
                <p className="text-xs text-slate-400 font-semibold">No technical skills added yet.</p>
                <p className="text-[11px] text-slate-500">Add your skills with proficiency levels (Beginner, Intermediate, Advanced, Expert) to build your candidate profile.</p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                {userSkillsList.map(s => (
                  <div key={s.id} className="p-3 rounded-xl bg-[#141c2e]/80 border border-powder-blue/20 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-white uppercase">{s.skill_name}</div>
                      <span className="text-[10px] font-semibold text-powder-blue uppercase tracking-wider px-2 py-0.5 rounded bg-powder-blue/15 inline-block mt-1">
                        {s.proficiency || 'Intermediate'}
                      </span>
                    </div>
                    <button onClick={() => handleDeleteSkill(s.id)} className="text-slate-400 hover:text-red-400 p-1.5 transition-colors" title="Remove Skill">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: PROJECTS */}
      {activeTab === 'projects' && (
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-powder-blue/20 space-y-6">
          <h3 className="text-sm font-bold uppercase text-white border-b border-white/10 pb-2">
            Featured Projects & Work Artifacts
          </h3>

          {/* Add Project Form */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-powder-blue/20 space-y-3">
            <span className="text-xs font-bold uppercase text-powder-blue block">Add New Project</span>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Project Title"
                value={newProj.title}
                onChange={(e) => setNewProj({ ...newProj, title: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="Technologies (comma separated)"
                value={newProj.technologies}
                onChange={(e) => setNewProj({ ...newProj, technologies: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Description & Impact"
              value={newProj.description}
              onChange={(e) => setNewProj({ ...newProj, description: e.target.value })}
              className="input-field text-xs resize-none"
            />
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="GitHub Repo URL"
                value={newProj.github_url}
                onChange={(e) => setNewProj({ ...newProj, github_url: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="Project Live URL"
                value={newProj.project_url}
                onChange={(e) => setNewProj({ ...newProj, project_url: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <button onClick={handleAddProject} className="glow-brand-button text-xs py-2 px-4 rounded-lg font-bold flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Save Project
            </button>
          </div>

          {/* Projects List or Empty State */}
          <div className="space-y-3">
            {projectsList.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-powder-blue/20 rounded-xl space-y-2 bg-slate-950/40">
                <FolderGit2 className="w-8 h-8 text-powder-blue/50 mx-auto" />
                <p className="text-xs text-slate-400 font-semibold">No featured projects added yet.</p>
                <p className="text-[11px] text-slate-500">Add project details, repo URLs, and live links to demonstrate practical code skills.</p>
              </div>
            ) : (
              projectsList.map(proj => (
                <div key={proj.id} className="p-4 rounded-xl bg-[#141c2e]/80 border border-powder-blue/15 space-y-2 relative">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-white uppercase">{proj.title}</h4>
                    <button onClick={() => handleDeleteProject(proj.id)} className="text-slate-400 hover:text-red-400 p-1 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-300">{proj.description}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-1">
                      {(Array.isArray(proj.technologies) ? proj.technologies : (proj.technologies || '').split(',')).map((t, idx) => (
                        <span key={idx} className="text-[10px] px-2 py-0.5 rounded bg-powder-blue/15 text-powder-blue border border-powder-blue/20 font-semibold">{t}</span>
                      ))}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-400">
                      {(proj.repo_url || proj.github_url) && (
                        <a href={proj.repo_url || proj.github_url} target="_blank" rel="noreferrer" className="hover:text-powder-blue flex items-center gap-1">
                          <Github className="w-3.5 h-3.5" /> Code
                        </a>
                      )}
                      {(proj.live_url || proj.project_url) && (
                        <a href={proj.live_url || proj.project_url} target="_blank" rel="noreferrer" className="hover:text-powder-blue flex items-center gap-1">
                          <Globe className="w-3.5 h-3.5" /> Live
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 5: EXPERIENCE */}
      {activeTab === 'experience' && (
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-powder-blue/20 space-y-6">
          <h3 className="text-sm font-bold uppercase text-white border-b border-white/10 pb-2">
            Work Experience & Internships
          </h3>

          {/* Add Experience Form */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-powder-blue/20 space-y-3">
            <span className="text-xs font-bold uppercase text-powder-blue block">Add Work Experience</span>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Company / Organization"
                value={newExp.company}
                onChange={(e) => setNewExp({ ...newExp, company: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="Position / Role"
                value={newExp.position}
                onChange={(e) => setNewExp({ ...newExp, position: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Start Date (e.g. Jun 2024)"
                value={newExp.start_date}
                onChange={(e) => setNewExp({ ...newExp, start_date: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="End Date (e.g. Present)"
                value={newExp.end_date}
                onChange={(e) => setNewExp({ ...newExp, end_date: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="text"
                placeholder="Technologies Used"
                value={newExp.technologies}
                onChange={(e) => setNewExp({ ...newExp, technologies: e.target.value })}
                className="input-field text-xs"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Responsibilities & Key Achievements"
              value={newExp.description}
              onChange={(e) => setNewExp({ ...newExp, description: e.target.value })}
              className="input-field text-xs resize-none"
            />
            <button onClick={handleAddExperience} className="glow-brand-button text-xs py-2 px-4 rounded-lg font-bold flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Save Experience Entry
            </button>
          </div>

          {/* Experience List or Empty State */}
          <div className="space-y-3">
            {experienceList.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-powder-blue/20 rounded-xl space-y-2 bg-slate-950/40">
                <Briefcase className="w-8 h-8 text-powder-blue/50 mx-auto" />
                <p className="text-xs text-slate-400 font-semibold">No work experience or internships added yet.</p>
                <p className="text-[11px] text-slate-500">Document your full-time roles, freelance gigs, or internships to highlight practical work background.</p>
              </div>
            ) : (
              experienceList.map(exp => (
                <div key={exp.id} className="p-4 rounded-xl bg-[#141c2e]/80 border border-powder-blue/15 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-white uppercase">{exp.role || exp.position}</h4>
                      <p className="text-xs text-powder-blue font-semibold">{exp.company} • <span className="text-slate-400">{exp.start_date || ''} {exp.end_date ? `- ${exp.end_date}` : exp.duration}</span></p>
                    </div>
                    <button onClick={() => handleDeleteExperience(exp.id)} className="text-slate-400 hover:text-red-400 p-1 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {exp.description && <p className="text-xs text-slate-300">{exp.description}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 6: CAREER PREFERENCES */}
      {activeTab === 'preferences' && (
        <div className="glass-card p-6 sm:p-8 rounded-2xl border border-powder-blue/20 space-y-6">
          <h3 className="text-sm font-bold uppercase text-white border-b border-white/10 pb-2">
            Career Preferences & Target Track
          </h3>

          <div className="space-y-6">
            {/* Target Job Role */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">Target Job Roles</label>
              <div className="flex flex-wrap gap-2">
                {[
                  'Full Stack Developer',
                  'Frontend Developer',
                  'Backend Developer',
                  'MERN Stack Developer',
                  'DevOps Engineer',
                  'Data Analyst',
                  'UI/UX Engineer',
                  'Cloud Architect',
                  'Software Quality Engineer'
                ].map(role => {
                  const isSelected = profileData.preferred_roles.includes(role);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          setProfileData({ ...profileData, preferred_roles: profileData.preferred_roles.filter(r => r !== role) });
                        } else {
                          setProfileData({ ...profileData, preferred_roles: [...profileData.preferred_roles, role] });
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                        isSelected
                          ? 'bg-powder-blue text-slate-950 border-powder-blue font-extrabold'
                          : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {role} {isSelected && '✓'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Work Preference */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">Work Preference</label>
              <div className="grid grid-cols-3 gap-3">
                {['Remote', 'Hybrid', 'Onsite'].map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setProfileData({ ...profileData, work_preference: mode })}
                    className={`p-3 rounded-xl border text-xs font-bold text-center transition-all ${
                      profileData.work_preference === mode
                        ? 'bg-powder-blue/25 text-powder-blue border-powder-blue/50'
                        : 'bg-slate-900/60 text-slate-400 border-slate-800'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Experience Level */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">Experience Level</label>
              <div className="grid sm:grid-cols-4 gap-3">
                {['Fresh Graduate', 'Entry (0-1 yrs)', 'Junior (1-2 yrs)', 'Mid-Senior (2+ yrs)'].map(level => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setProfileData({ ...profileData, experience_level: level })}
                    className={`p-3 rounded-xl border text-xs font-bold text-left transition-all ${
                      profileData.experience_level === level
                        ? 'bg-powder-blue/25 text-powder-blue border-powder-blue/50'
                        : 'bg-slate-900/60 text-slate-400 border-slate-800'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            {/* Preferred Locations */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Preferred Locations</label>
              <input
                type="text"
                placeholder="e.g. Remote, Bangalore, Mumbai (comma separated)"
                value={Array.isArray(profileData.preferred_locations) ? profileData.preferred_locations.join(', ') : profileData.preferred_locations}
                onChange={(e) => setProfileData({
                  ...profileData,
                  preferred_locations: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
                })}
                className="input-field text-xs"
              />
            </div>

            {/* Preferred Technologies */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Preferred Technologies</label>
              <input
                type="text"
                placeholder="e.g. React, Node.js, PostgreSQL, Docker (comma separated)"
                value={Array.isArray(profileData.preferred_technologies) ? profileData.preferred_technologies.join(', ') : profileData.preferred_technologies}
                onChange={(e) => setProfileData({
                  ...profileData,
                  preferred_technologies: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
                })}
                className="input-field text-xs"
              />
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
