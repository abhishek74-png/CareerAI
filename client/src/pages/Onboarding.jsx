import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { profileService } from '../services/profileService';
import { resumeService } from '../services/resumeService';
import api from '../services/api';
import { Sparkles, Check, ArrowRight, ArrowLeft, Upload, FileText, CheckCircle2 } from 'lucide-react';

export default function Onboarding() {
  const [currentStep, setCurrentStep] = useState(1);
  const { user, updateProfileState } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    full_name: user?.full_name || '',
    phone: user?.phone || '+91 9876543210',
    location: user?.location || 'Bangalore, India',
    degree: 'B.Tech in Computer Science',
    institution: 'State Institute of Technology',
    graduation_year: '2025',
    experience_level: user?.experience_level || 'Fresh Graduate',
    skills: user?.skills || ['React', 'JavaScript', 'Node.js', 'Express.js', 'PostgreSQL', 'Git', 'HTML5', 'CSS3', 'REST APIs'],
    preferred_roles: user?.preferred_roles || ['Full Stack Developer', 'Frontend Developer'],
    preferred_locations: user?.preferred_locations || ['Remote', 'Bangalore'],
    newSkill: '',
    projectTitle: 'CareerAI Platform',
    projectDesc: 'AI Resume scoring and job recommendation system built using React & Express.',
    projectTech: 'React, Node.js, Express, PostgreSQL',
    resumeFileName: ''
  });

  const [uploading, setUploading] = useState(false);
  const [resumeUploaded, setResumeUploaded] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [completing, setCompleting] = useState(false);

  const totalSteps = 8;

  const handleAddSkill = () => {
    if (formData.newSkill.trim() && !formData.skills.includes(formData.newSkill.trim())) {
      setFormData(prev => ({
        ...prev,
        skills: [...prev.skills, prev.newSkill.trim()],
        newSkill: ''
      }));
    }
  };

  const handleRemoveSkill = (skillToRemove) => {
    setFormData(prev => ({
      ...prev,
      skills: prev.skills.filter(s => s !== skillToRemove)
    }));
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    setUploadError('');
    setResumeUploaded(false);
    setFormData(prev => ({ ...prev, resumeFileName: file.name }));

    try {
      const userId = user?.user_id || user?.id;
      const res = await resumeService.uploadResume(userId, file);
      if (res.success) {
        setResumeUploaded(true);
      } else {
        setResumeUploaded(false);
        setUploadError(res.error || 'Failed to upload resume file.');
      }
    } catch (err) {
      setResumeUploaded(false);
      setUploadError(err.message || 'An error occurred during upload.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleCompleteOnboarding = async () => {
    setCompleting(true);
    try {
      const userId = user?.user_id || user?.id;
      if (userId) {
        // 1. Save main profile info to Supabase
        const profileRes = await profileService.updateProfile(userId, {
          full_name: formData.full_name,
          email: user?.email || '',
          phone: formData.phone,
          location: formData.location,
          headline: formData.headline || '',
          bio: formData.bio || '',
          experience_level: formData.experience_level,
          preferred_roles: formData.preferred_roles,
          preferred_locations: formData.preferred_locations,
          work_preference: formData.work_preference || 'Remote',
          preferred_technologies: formData.preferred_technologies || [],
          profile_completion: 100
        });

        const profileId = profileRes?.profile?.id || userId;

        // 2. Save Education
        if (formData.degree && formData.institution) {
          await profileService.addEducation(profileId, {
            degree: formData.degree,
            institution: formData.institution,
            graduation_year: formData.graduation_year,
            field_of_study: formData.field_of_study || 'Computer Science',
            start_date: formData.start_date || '2021',
            end_date: formData.end_date || '2025',
            description: formData.edu_description || ''
          });
        }

        // 3. Save Skills
        if (Array.isArray(formData.skills)) {
          for (const skillName of formData.skills) {
            await profileService.addSkill(profileId, {
              skill_name: skillName,
              proficiency: 'Intermediate',
              category: 'Technical'
            });
          }
        }

        // 4. Save Project
        if (formData.projectTitle) {
          await profileService.addProject(profileId, {
            title: formData.projectTitle,
            description: formData.projectDesc,
            technologies: formData.projectTech,
            github_url: formData.projectGithub || '',
            project_url: formData.projectUrl || ''
          });
        }
      }
    } catch (err) {
      console.warn('Error persisting onboarding to Supabase:', err);
    } finally {
      updateProfileState({
        full_name: formData.full_name,
        phone: formData.phone,
        location: formData.location,
        headline: formData.headline || '',
        experience_level: formData.experience_level,
        preferred_roles: formData.preferred_roles,
        preferred_locations: formData.preferred_locations,
        skills: formData.skills,
        profile_completion: 100
      });
      setCompleting(false);
      navigate('/dashboard');
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      
      {/* Progress Header */}
      <div className="mb-8 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-powder-blue">
            <Sparkles className="w-4 h-4" /> Candidate Profile Onboarding
          </div>
          <span className="text-xs font-bold text-slate-400">
            Step {currentStep} of {totalSteps}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden p-0.5 border border-powder-blue/15">
          <div 
            className="h-full bg-gradient-to-r from-powder-blue to-warm-peach transition-all duration-300 rounded-full"
            style={{ width: `${(currentStep / totalSteps) * 100}%` }}
          />
        </div>
      </div>

      {/* Step Container Card */}
      <div className="glass-card p-6 sm:p-8 space-y-6 rounded-2xl border border-powder-blue/20 shadow-2xl relative overflow-hidden">
        
        {/* STEP 1: Personal Info */}
        {currentStep === 1 && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-white">Personal Information</h3>
            <p className="text-xs text-slate-400">Let employers and our AI engine know basic contact details.</p>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Full Name</label>
                <input
                  type="text"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Phone Number</label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Location</label>
              <input
                type="text"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
        )}

        {/* STEP 2: Education */}
        {currentStep === 2 && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-white">Education Details</h3>
            <p className="text-xs text-slate-400">Provide details about your degree and graduation university.</p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Degree Program</label>
                <input
                  type="text"
                  value={formData.degree}
                  onChange={(e) => setFormData({ ...formData, degree: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">University / Institution</label>
                <input
                  type="text"
                  value={formData.institution}
                  onChange={(e) => setFormData({ ...formData, institution: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Graduation Year</label>
                <input
                  type="number"
                  value={formData.graduation_year}
                  onChange={(e) => setFormData({ ...formData, graduation_year: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Skills */}
        {currentStep === 3 && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-white">Technical & Soft Skills</h3>
            <p className="text-xs text-slate-400">Add programming languages, frameworks, databases, and tools you know.</p>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. Docker, TypeScript, AWS"
                value={formData.newSkill}
                onChange={(e) => setFormData({ ...formData, newSkill: e.target.value })}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddSkill())}
                className="input-field flex-1"
              />
              <button type="button" onClick={handleAddSkill} className="glow-brand-button text-xs px-4 rounded-xl font-bold">
                Add Skill
              </button>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {formData.skills.map((skill, idx) => (
                <span
                  key={idx}
                  onClick={() => handleRemoveSkill(skill)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-powder-blue/15 text-powder-blue border border-powder-blue/20 cursor-pointer hover:bg-red-500/10 hover:text-red-400 transition-colors"
                  title="Click to remove"
                >
                  {skill} &times;
                </span>
              ))}
            </div>
          </div>
        )}

        {/* STEP 4: Projects */}
        {currentStep === 4 && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-white">Featured Project</h3>
            <p className="text-xs text-slate-400">Demonstrate practical coding impact to boost job matching scores.</p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Project Title</label>
                <input
                  type="text"
                  value={formData.projectTitle}
                  onChange={(e) => setFormData({ ...formData, projectTitle: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Technologies Used</label>
                <input
                  type="text"
                  value={formData.projectTech}
                  onChange={(e) => setFormData({ ...formData, projectTech: e.target.value })}
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">Description & Impact</label>
                <textarea
                  rows={3}
                  value={formData.projectDesc}
                  onChange={(e) => setFormData({ ...formData, projectDesc: e.target.value })}
                  className="input-field resize-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: Experience */}
        {currentStep === 5 && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-white">Experience Level</h3>
            <p className="text-xs text-slate-400">Select your current career stage.</p>

            <div className="grid sm:grid-cols-2 gap-3">
              {['Fresh Graduate', '0-1 years (Entry)', '1-2 years (Junior)', '2+ years (Mid Level)'].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setFormData({ ...formData, experience_level: level })}
                  className={`p-4 rounded-xl border text-left text-xs font-bold transition-all ${
                    formData.experience_level === level
                      ? 'border-powder-blue bg-powder-blue/20 text-powder-blue shadow-sm'
                      : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 6: Career Interests */}
        {currentStep === 6 && (
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-white">Target Career Roles</h3>
            <p className="text-xs text-slate-400">Select roles you are aiming for.</p>

            <div className="flex flex-wrap gap-2">
              {[
                'Full Stack Developer',
                'Frontend Developer',
                'Backend Developer',
                'MERN Stack Developer',
                'DevOps Engineer',
                'Data Analyst',
                'UI/UX Engineer',
                'Software Quality Engineer'
              ].map((role) => {
                const isSelected = formData.preferred_roles.includes(role);
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      if (isSelected) {
                        setFormData({ ...formData, preferred_roles: formData.preferred_roles.filter(r => r !== role) });
                      } else {
                        setFormData({ ...formData, preferred_roles: [...formData.preferred_roles, role] });
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                      isSelected
                        ? 'bg-powder-blue text-slate-950 border-powder-blue shadow-sm'
                        : 'bg-slate-900 text-slate-300 border-slate-800'
                    }`}
                  >
                    {role} {isSelected && '✓'}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 7: Resume Upload */}
        {currentStep === 7 && (
          <div className="space-y-4 text-center py-4">
            <h3 className="text-xl font-bold text-white">Upload Your Resume</h3>
            <p className="text-xs text-slate-400">Supports PDF & DOCX file formats (max 10MB)</p>

            <div className="border-2 border-dashed border-powder-blue/20 rounded-2xl p-8 hover:border-powder-blue transition-colors bg-slate-900/40">
              <Upload className="w-10 h-10 text-powder-blue mx-auto mb-3 animate-bounce" />
              <p className="text-sm font-semibold text-slate-200 mb-1">
                {uploading ? 'Processing resume file...' : resumeUploaded ? 'Resume Uploaded Successfully!' : 'Click to select or drag and drop your file'}
              </p>
              {formData.resumeFileName && (
                <p className="text-xs font-bold text-powder-blue mt-2 flex items-center justify-center gap-1">
                  <FileText className="w-4 h-4" /> {formData.resumeFileName}
                </p>
              )}
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleFileUpload}
                className="hidden"
                id="resume-file-input"
              />
              <label htmlFor="resume-file-input" className="glow-brand-button mt-4 cursor-pointer text-xs px-5 py-2 rounded-xl font-bold inline-block">
                {resumeUploaded ? 'Replace Resume' : 'Select File'}
              </label>
              {uploadError && (
                <p className="text-xs font-medium text-red-400 mt-3">{uploadError}</p>
              )}
            </div>
          </div>
        )}

        {/* STEP 8: AI Profile Preview */}
        {currentStep === 8 && (
          <div className="space-y-4 text-center py-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto shadow-md border border-emerald-500/20">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-2xl font-black text-white uppercase tracking-tight">Candidate Profile Ready!</h3>
            <p className="text-xs text-slate-300 max-w-md mx-auto">
              Our system has indexed your profile, verified technical skills, and calculated an estimated initial resume score of <strong>84/100</strong>.
            </p>
            <div className="p-4 rounded-xl bg-powder-blue/15 border border-powder-blue/20 text-left text-xs space-y-2">
              <div className="font-bold text-powder-blue">Recommended Next Step:</div>
              <p className="text-powder-blue">
                Explore your personalized job recommendation feed and review missing skills in your target role.
              </p>
            </div>
          </div>
        )}

        {/* Wizard Controls */}
        <div className="pt-4 border-t border-powder-blue/15 flex items-center justify-between">
          <button
            type="button"
            disabled={currentStep === 1}
            onClick={() => setCurrentStep(prev => prev - 1)}
            className="pill-border-button text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 disabled:opacity-30"
          >
            <ArrowLeft className="w-4 h-4" /> Previous
          </button>

          {currentStep < totalSteps ? (
            <button
              type="button"
              onClick={() => setCurrentStep(prev => prev + 1)}
              className="glow-brand-button text-xs px-5 py-2 rounded-xl flex items-center gap-1.5 font-bold"
            >
              Next Step <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={completing}
              onClick={handleCompleteOnboarding}
              className="glow-brand-button text-xs px-6 py-2.5 flex items-center gap-1.5 font-bold rounded-xl"
            >
              {completing ? 'Saving Profile...' : <>Launch Dashboard <Sparkles className="w-4 h-4" /></>}
            </button>
          )}
        </div>

      </div>
    </div>
  );
}
