import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  DataService,
  Project,
  GalleryItem,
  ProjectCategory,
  PROJECT_CATEGORIES,
} from '../services/data.service';
import { MediaInputComponent } from '../shared/media-input/media-input';

@Component({
  selector: 'app-admin-projects',
  standalone: true,
  imports: [CommonModule, FormsModule, MediaInputComponent],
  templateUrl: './admin-projects.html',
  styleUrl: './admin-projects.css'
})
export class AdminProjectsComponent implements OnInit {
  private data = inject(DataService);

  projects: Project[] = [];
  readonly categories = PROJECT_CATEGORIES;
  showModal = false;
  isEditing = false;
  deleteConfirmId: number | null = null;

  form: Omit<Project, 'id'> & { id?: number } = this.emptyForm();

  ngOnInit(): void {
    this.projects = this.data.getProjects();
  }

  private emptyForm(): Omit<Project, 'id'> & { id?: number } {
    return { title: '', thumb: '', description: '', gallery: [], category: 'Residential' };
  }

  openAdd(): void {
    this.form = this.emptyForm();
    this.isEditing = false;
    this.showModal = true;
  }

  openEdit(project: Project): void {
    this.form = {
      id: project.id,
      title: project.title,
      thumb: project.thumb,
      description: project.description,
      category: project.category ?? 'Residential',
      gallery: project.gallery.map(g => ({ ...g }))
    };
    this.isEditing = true;
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
  }

  addGalleryItem(): void {
    this.form.gallery.push({ type: 'image', url: '' });
  }

  removeGalleryItem(index: number): void {
    this.form.gallery.splice(index, 1);
  }

  moveUp(index: number): void {
    if (index === 0) return;
    const arr = this.form.gallery;
    [arr[index - 1], arr[index]] = [arr[index], arr[index - 1]];
  }

  moveDown(index: number): void {
    if (index === this.form.gallery.length - 1) return;
    const arr = this.form.gallery;
    [arr[index], arr[index + 1]] = [arr[index + 1], arr[index]];
  }

  save(): void {
    if (!this.form.title.trim()) return;
    const payload = {
      title: this.form.title.trim(),
      thumb: this.form.thumb.trim(),
      description: this.form.description.trim(),
      category: (this.form.category ?? 'Residential') as ProjectCategory,
      gallery: this.form.gallery.filter(g => g.url.trim())
    };
    if (this.isEditing && this.form.id !== undefined) {
      this.data.updateProject({ ...payload, id: this.form.id });
    } else {
      this.data.addProject(payload);
    }
    this.projects = this.data.getProjects();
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
      this.data.deleteProject(this.deleteConfirmId);
      this.projects = this.data.getProjects();
      this.deleteConfirmId = null;
    }
  }

  imageCount(project: Project): number {
    return project.gallery.filter(g => g.type === 'image').length;
  }

  videoCount(project: Project): number {
    return project.gallery.filter(g => g.type === 'video').length;
  }
}
