import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MediaInputComponent } from '../shared/media-input/media-input';
import { DataService, TeamMember } from '../services/data.service';

@Component({
  selector: 'app-admin-team',
  standalone: true,
  imports: [CommonModule, FormsModule, MediaInputComponent],
  templateUrl: './admin-team.html',
  styleUrl: './admin-team.css'
})
export class AdminTeamComponent implements OnInit {
  private data = inject(DataService);

  team: TeamMember[] = [];
  showModal = false;
  isEditing = false;
  deleteConfirmId: number | null = null;

  form: Omit<TeamMember, 'id'> & { id?: number } = this.emptyForm();

  ngOnInit(): void {
    this.team = this.data.getTeam();
  }

  private emptyForm(): Omit<TeamMember, 'id'> & { id?: number } {
    return { name: '', thumb: '', role: '', phone: '', email: '', company: 'Sinar' };
  }

  get sjMembers(): TeamMember[] {
    return this.team.filter(t => t.company === 'SJ');
  }

  get sinarMembers(): TeamMember[] {
    return this.team.filter(t => t.company === 'Sinar');
  }

  openAdd(): void {
    this.form = this.emptyForm();
    this.isEditing = false;
    this.showModal = true;
  }

  openEdit(member: TeamMember): void {
    this.form = { ...member };
    this.isEditing = true;
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
  }

  save(): void {
    if (!this.form.name.trim()) return;
    const payload = {
      name: this.form.name.trim(),
      thumb: this.form.thumb.trim(),
      role: this.form.role.trim(),
      phone: this.form.phone.trim(),
      email: this.form.email.trim(),
      company: this.form.company
    };
    if (this.isEditing && this.form.id !== undefined) {
      this.data.updateTeamMember({ ...payload, id: this.form.id });
    } else {
      this.data.addTeamMember(payload);
    }
    this.team = this.data.getTeam();
    this.closeModal();
  }

  confirmDelete(id: number): void {
    this.deleteConfirmId = id;
  }

  cancelDelete(): void {
    this.deleteConfirmId = null;
  }

  doDelete(): void {
    if (this.deleteConfirmId !== null) {
      this.data.deleteTeamMember(this.deleteConfirmId);
      this.team = this.data.getTeam();
      this.deleteConfirmId = null;
    }
  }
}
