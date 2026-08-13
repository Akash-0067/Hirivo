import { Job } from "../models/job.model.js";
import { Application } from "../models/application.model.js";

// admin post job
export const postJob = async (req, res) => {
    try {
        const { title, description, requirements, salary, location, jobType, experience, position, companyId, isFeatured } = req.body;
        const userId = req.id;

        if (!title || !description || !requirements || !salary || !location || !jobType || !experience || !position || !companyId) {
            return res.status(400).json({
                message: "Something is missing.",
                success: false
            })
        };

        const requirementsArray = Array.isArray(requirements) 
            ? requirements 
            : requirements.split(",").map(r => r.trim()).filter(Boolean);

        const job = await Job.create({
            title,
            description,
            requirements: requirementsArray,
            salary: Number(salary),
            location,
            jobType,
            experienceLevel: Number(experience),
            position: Number(position),
            company: companyId,
            created_by: userId,
            isFeatured: Boolean(isFeatured)
        });

        return res.status(201).json({
            message: "New job posted successfully on Hirivo.",
            job,
            success: true
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: "Error posting job", success: false });
    }
}

// student / job seeker get all jobs with filters
export const getAllJobs = async (req, res) => {
    try {
        const keyword = req.query.keyword || "";
        const location = req.query.location || "";
        const jobType = req.query.jobType || "";

        const query = {
            $and: []
        };

        if (keyword) {
            query.$and.push({
                $or: [
                    { title: { $regex: keyword, $options: "i" } },
                    { description: { $regex: keyword, $options: "i" } },
                    { requirements: { $regex: keyword, $options: "i" } }
                ]
            });
        }

        if (location) {
            query.$and.push({ location: { $regex: location, $options: "i" } });
        }

        if (jobType) {
            query.$and.push({ jobType: { $regex: jobType, $options: "i" } });
        }

        const filterQuery = query.$and.length > 0 ? query : {};

        const jobs = await Job.find(filterQuery).populate({
            path: "company"
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            jobs: jobs || [],
            success: true
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: "Error fetching jobs", success: false });
    }
}

// get job by id
export const getJobById = async (req, res) => {
    try {
        const jobId = req.params.id;
        const job = await Job.findByIdAndUpdate(
            jobId,
            { $inc: { views: 1 } },
            { new: true }
        ).populate({
            path: "applications"
        }).populate({
            path: "company"
        });

        if (!job) {
            return res.status(404).json({
                message: "Job not found.",
                success: false
            })
        };

        return res.status(200).json({ job, success: true });
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: "Error fetching job details", success: false });
    }
}

// admin posted jobs
export const getAdminJobs = async (req, res) => {
    try {
        const adminId = req.id;
        const jobs = await Job.find({ created_by: adminId }).populate({
            path: 'company',
            options: { sort: { createdAt: -1 } }
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            jobs: jobs || [],
            success: true
        })
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: "Error fetching recruiter jobs", success: false });
    }
}

// recruiter dashboard analytics stats
export const getRecruiterStats = async (req, res) => {
    try {
        const adminId = req.id;
        const jobs = await Job.find({ created_by: adminId });
        const jobIds = jobs.map(j => j._id);

        const applications = await Application.find({ job: { $in: jobIds } });

        const stats = {
            totalJobs: jobs.length,
            totalApplications: applications.length,
            pending: applications.filter(a => a.status === 'pending').length,
            accepted: applications.filter(a => a.status === 'accepted').length,
            rejected: applications.filter(a => a.status === 'rejected').length,
            totalViews: jobs.reduce((acc, curr) => acc + (curr.views || 0), 0)
        };

        return res.status(200).json({
            stats,
            success: true
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: "Error fetching recruiter stats", success: false });
    }
}

// AI Resume Shortener & Job Tailoring System
export const shortenResume = async (req, res) => {
    try {
        const jobId = req.params.id;
        const { candidateSkills, candidateBio, experienceYears } = req.body;

        const job = await Job.findById(jobId).populate("company");
        if (!job) {
            return res.status(404).json({ message: "Job position not found", success: false });
        }

        const requiredSkills = job.requirements || [];
        const userSkillsList = Array.isArray(candidateSkills) 
            ? candidateSkills 
            : (typeof candidateSkills === 'string' ? candidateSkills.split(',').map(s => s.trim()).filter(Boolean) : []);

        // Calculate skill match
        const matchedSkills = [];
        const missingSkills = [];

        requiredSkills.forEach(reqSkill => {
            const isMatch = userSkillsList.some(uSkill => 
                uSkill.toLowerCase().includes(reqSkill.toLowerCase()) || 
                reqSkill.toLowerCase().includes(uSkill.toLowerCase())
            );
            if (isMatch) {
                matchedSkills.push(reqSkill);
            } else {
                missingSkills.push(reqSkill);
            }
        });

        const skillMatchPercentage = requiredSkills.length > 0 
            ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
            : 85;

        // Experience eligibility evaluation
        const requiredExp = job.experienceLevel || 0;
        const candidateExp = Number(experienceYears) || 0;

        let eligibilityStatus = "Eligible";
        let eligibilityBadge = "bg-emerald-50 text-emerald-700 border-emerald-200";

        if (skillMatchPercentage >= 75 && candidateExp >= requiredExp) {
            eligibilityStatus = "Highly Eligible";
            eligibilityBadge = "bg-emerald-50 text-emerald-700 border-emerald-200";
        } else if (skillMatchPercentage >= 50) {
            eligibilityStatus = "Eligible with Minor Skill Gap";
            eligibilityBadge = "bg-indigo-50 text-indigo-700 border-indigo-200";
        } else {
            eligibilityStatus = "Requires Upskilling";
            eligibilityBadge = "bg-amber-50 text-amber-700 border-amber-200";
        }

        // Generate Shortened Tailored Resume Summary
        const executiveSummary = `Dynamic professional with ${candidateExp > 0 ? candidateExp + '+ years' : 'hands-on project'} experience specializing in ${matchedSkills.length > 0 ? matchedSkills.slice(0, 3).join(', ') : 'modern software development'}. Proven track record aligned with ${job.title} role at ${job.company?.name || 'target organization'}.`;

        const impactHighlights = [
            `Demonstrated mastery in core technologies: ${matchedSkills.length > 0 ? matchedSkills.join(', ') : 'Industry Standard Practices'}.`,
            `Engineered scalable solutions tailored to ${job.location || 'remote/hybrid'} deployment requirements.`,
            `Strong alignment with ${job.title} responsibilities, driving execution efficiency and team deliverables.`
        ];

        return res.status(200).json({
            success: true,
            jobTitle: job.title,
            companyName: job.company?.name || "Company",
            matchScore: skillMatchPercentage,
            eligibilityStatus,
            eligibilityBadge,
            matchedSkills,
            missingSkills,
            shortenedResume: {
                executiveSummary,
                coreSkills: userSkillsList.length > 0 ? userSkillsList : matchedSkills,
                impactHighlights,
                tailoredCoverPitch: `I am thrilled to apply for the ${job.title} position at ${job.company?.name || 'your company'}. With expertise in ${matchedSkills.join(', ') || 'software development'}, I am confident in adding immediate value to your team.`
            }
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({ message: "Error tailoring resume", success: false });
    }
}

