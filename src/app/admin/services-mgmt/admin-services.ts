import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MediaInputComponent } from '../shared/media-input/media-input';
import { DataService, Service } from '../services/data.service';

@Component({
  selector: 'app-admin-services-management',
  standalone: true,
  imports: [CommonModule, FormsModule, MediaInputComponent],
  templateUrl: './admin-services.html',
  styleUrl: './admin-services.css'
})
export class AdminServicesManagementComponent implements OnInit {
  private data = inject(DataService);

  services: Service[] = [];
  showModal = false;
  isEditing = false;
  deleteConfirmId: number | null = null;

  form: Omit<Service, 'id'> & { id?: number } = this.emptyForm();

  ngOnInit(): void {
    this.services = this.data.getServices();
  }

  private emptyForm(): Omit<Service, 'id'> & { id?: number } {
    return { title: '', image: '', description: '', galleryImage: '' };
  }

  openAdd(): void {
    this.form = this.emptyForm();
    this.isEditing = false;
    this.showModal = true;
  }

  openEdit(service: Service): void {
    this.form = { ...service };
    this.isEditing = true;
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
  }

  save(): void {
    if (!this.form.title.trim()) return;
    const payload = {
      title: this.form.title.trim(),
      image: this.form.image.trim(),
      description: this.form.description.trim(),
      galleryImage: this.form.galleryImage.trim()
    };
    if (this.isEditing && this.form.id !== undefined) {
      this.data.updateService({ ...payload, id: this.form.id });
    } else {
      this.data.addService(payload);
    }
    this.services = this.data.getServices();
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
      this.data.deleteService(this.deleteConfirmId);
      this.services = this.data.getServices();
      this.deleteConfirmId = null;
    }
  }
}
